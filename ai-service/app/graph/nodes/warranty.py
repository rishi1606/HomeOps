import asyncio
import json
import logging
from typing import Any
from langchain_core.messages import AIMessage, HumanMessage

from app.graph.state import HouseholdAgentState
from app.llm.factory import get_chat_model
from app.prompts.warranty import warranty_prompt, WarrantyDocumentAnalysis, WarrantyCoverageStatus
from app.prompts.supervisor import NextAgentRoute
from app.tools.appliances import fetch_household_appliances
from app.tools.warranties import fetch_appliance_details, fetch_household_documents
from app.services.rag import document_rag

logger = logging.getLogger("homeops.graph.nodes.warranty")


def _extract_user_message(state: HouseholdAgentState) -> str:
    for msg in reversed(state.get("messages", [])):
        if isinstance(msg, HumanMessage) or (hasattr(msg, "type") and msg.type == "human"):
            return msg.content
        if isinstance(msg, dict) and msg.get("role") == "user":
            return msg.get("content", "")
    return ""


async def _gather_warranty_and_document_context(
    household_id: str,
    appliance_name: str | None,
    user_message: str,
) -> tuple[dict[str, Any] | None, list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Fetches matching appliances, detailed warranty/service records, document metadata,
    and performs lazy Qdrant sync + Hybrid RAG search over uploaded PDF contents.
    """
    search_kw = appliance_name.split()[0] if appliance_name else None

    appliances = []
    if search_kw:
        appliances = await fetch_household_appliances(household_id=household_id, search=search_kw)
    if not appliances:
        appliances = await fetch_household_appliances(household_id=household_id, search=None)

    matched_appliance = appliances[0] if appliances else None

    candidate_ids = [a["id"] for a in appliances[:3] if a.get("id") is not None]
    detail_tasks = [fetch_appliance_details(household_id=household_id, appliance_id=aid) for aid in candidate_ids]

    primary_appliance_id = matched_appliance.get("id") if matched_appliance and search_kw else None
    doc_task = fetch_household_documents(
        household_id=household_id,
        search=search_kw if primary_appliance_id is None else None,
        appliance_id=primary_appliance_id,
    )
    all_docs_task = fetch_household_documents(household_id=household_id, search=None)

    results = await asyncio.gather(*detail_tasks, doc_task, all_docs_task)
    detailed_records = [r for r in results[:-2] if r is not None]
    documents = results[-2]
    all_household_docs = results[-1]

    if not documents and primary_appliance_id is not None:
        documents = await fetch_household_documents(household_id=household_id, search=search_kw)
    if not documents and search_kw:
        documents = all_household_docs

    # Lazily sync any unindexed household PDFs into Qdrant, then run Hybrid RAG search
    rag_hits: list[dict[str, Any]] = []
    try:
        docs_to_sync = all_household_docs or documents
        if docs_to_sync:
            await document_rag.sync_missing_documents(household_id=household_id, documents=docs_to_sync)
        rag_hits = await document_rag.search(
            household_id=household_id,
            query=user_message or (appliance_name or "warranty invoice"),
            appliance_id=primary_appliance_id,
        )
    except Exception as rag_exc:
        logger.warning("Qdrant RAG search unavailable (continuing with MySQL metadata): %s", str(rag_exc))

    # Avoid attaching an unrelated appliance card when querying non-appliance docs (e.g., electricity bill)
    if not search_kw:
        top_hit_app_id = rag_hits[0].get("appliance_id") if rag_hits else None
        if top_hit_app_id is not None:
            matched_appliance = next((a for a in appliances if a.get("id") == top_hit_app_id), None)
        else:
            matched_appliance = None

        if matched_appliance is None:
            top_doc_ids = {h.get("document_id") for h in rag_hits if h.get("document_id") is not None}
            if top_doc_ids:
                documents = [d for d in (all_household_docs or documents) if d.get("id") in top_doc_ids]

    return matched_appliance, detailed_records, documents, rag_hits


async def document_warranty_node(state: HouseholdAgentState) -> dict[str, Any]:
    """
    Document & Warranty Specialist Node for HomeOps.

    1. Resolves target appliance(s) and loads warranty + service history.
    2. Queries uploaded household documents and syncs/searches PDF chunks in Qdrant.
    3. Invokes Groq grounded in both MySQL records and retrieved PDF excerpts.
    4. Returns verified warranty coverage, matched documents, and PDF citations.
    """
    household_id = state.get("household_id", "")
    user_role = state.get("user_role", "member")
    appliance_name = state.get("appliance_name")
    user_message = _extract_user_message(state)

    matched_appliance, detailed_records, documents, rag_hits = await _gather_warranty_and_document_context(
        household_id=household_id,
        appliance_name=appliance_name,
        user_message=user_message,
    )

    warranty_json = (
        json.dumps(detailed_records, indent=2, default=str)
        if detailed_records
        else f"No registered appliance warranty records found for household '{household_id}'."
    )
    document_json = (
        json.dumps(documents, indent=2, default=str)
        if documents
        else f"No uploaded invoices, warranty cards, or manuals found for household '{household_id}'."
    )
    if rag_hits:
        rag_excerpts = "\n\n".join(
            f"[Source: {h.get('title')} ({h.get('original_filename')}), Page {h.get('page', 1)}]\n{h.get('text')}"
            for h in rag_hits
        )
    else:
        rag_excerpts = "No matching PDF text excerpts retrieved."

    primary_warranties = detailed_records[0].get("warranties", []) if detailed_records else []

    try:
        model = get_chat_model()
        structured_model = model.with_structured_output(WarrantyDocumentAnalysis)
        chain = warranty_prompt | structured_model

        analysis: WarrantyDocumentAnalysis = await chain.ainvoke({
            "household_id": household_id,
            "user_role": user_role,
            "appliance_name": appliance_name or (matched_appliance.get("name") if matched_appliance else "None specified"),
            "warranty_records": warranty_json,
            "document_records": document_json,
            "rag_excerpts": rag_excerpts,
            "user_message": user_message,
        })

        logger.info(
            "Document & Warranty specialist resolved query for household %s: status=%s, docs=%d, rag_hits=%d",
            household_id,
            analysis.coverage_status.value,
            len(documents),
            len(rag_hits),
        )

        warranty_payload = {
            "coverage_status": analysis.coverage_status.value,
            "expiry_date": analysis.expiry_date,
            "provider": analysis.provider,
            "summary": analysis.summary,
            "recommended_action": analysis.recommended_action,
            "warranties": primary_warranties,
            "citations": rag_hits[:3],
        }

        return {
            "routed_specialist": "document_warranty",
            "appliance_name": analysis.appliance_identified or appliance_name,
            "matched_appliance": matched_appliance,
            "warranty_details": warranty_payload,
            "matched_documents": documents[:5],
            "final_response": analysis.resident_response,
            "messages": [AIMessage(content=analysis.resident_response)],
            "next_step": NextAgentRoute.FINISH.value,
        }

    except Exception as exc:
        logger.error("Error in document_warranty_node: %s", str(exc))

        primary_record = detailed_records[0] if detailed_records else matched_appliance
        raw_status = primary_record.get("warranty_status", "none") if primary_record else "none"
        status_map = {
            "active": WarrantyCoverageStatus.ACTIVE.value,
            "expiring_soon": WarrantyCoverageStatus.EXPIRING_SOON.value,
            "expired": WarrantyCoverageStatus.EXPIRED.value,
        }
        normalized_status = status_map.get(raw_status, WarrantyCoverageStatus.NONE.value)

        first_warranty = primary_warranties[0] if primary_warranties else None
        expiry_date = first_warranty.get("end_date") if first_warranty else None
        provider = first_warranty.get("provider") if first_warranty else None

        parts = []
        if primary_record:
            parts.append(f"For {primary_record.get('name')}, registered warranty status is {raw_status}.")
            if first_warranty:
                parts.append(
                    f"Provider: {provider or 'Registered'} ({first_warranty.get('warranty_type', 'manufacturer')}), valid until {expiry_date}."
                )
        else:
            parts.append(f"No matching appliance warranty record was found in household {household_id}.")

        if rag_hits:
            parts.append(f"Relevant detail from {rag_hits[0].get('title')}: {rag_hits[0].get('text')[:240]}")
        elif documents:
            doc_titles = ", ".join(f"{d.get('title')} ({d.get('category')})" for d in documents[:5])
            parts.append(f"Uploaded documents found: {doc_titles}.")
        else:
            parts.append("No matching invoices, warranty cards, or manuals are uploaded yet.")

        fallback_reply = "\n\n".join(parts)

        return {
            "routed_specialist": "document_warranty",
            "matched_appliance": matched_appliance,
            "warranty_details": {
                "coverage_status": normalized_status,
                "expiry_date": expiry_date,
                "provider": provider,
                "summary": parts[0],
                "recommended_action": None if documents else "Upload your invoice or warranty card in Documents.",
                "warranties": primary_warranties,
                "citations": rag_hits[:3],
            },
            "matched_documents": documents[:5],
            "final_response": fallback_reply,
            "messages": [AIMessage(content=fallback_reply)],
            "next_step": NextAgentRoute.FINISH.value,
        }
