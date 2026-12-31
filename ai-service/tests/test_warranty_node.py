import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableLambda

from app.tools.warranties import fetch_appliance_details, fetch_household_documents
from app.graph.nodes.warranty import document_warranty_node
from app.prompts.warranty import WarrantyDocumentAnalysis, WarrantyCoverageStatus
from app.graph.state import HouseholdAgentState
from app.prompts.supervisor import NextAgentRoute


@pytest.mark.asyncio
async def test_fetch_appliance_details_and_documents():
    """
    Verifies that fetch_appliance_details and fetch_household_documents
    sanitize warranty records and document metadata from internal Node.js APIs.
    """
    mock_detail_payload = {
        "success": True,
        "data": {
            "id": 1,
            "name": "Samsung French Door Refrigerator",
            "brand": "Samsung",
            "model_number": "RF28R7351SR",
            "serial_number": "SAMS-FRIDGE-9921",
            "category_name": "Refrigeration",
            "location": "Kitchen",
            "status": "active",
            "overall_warranty_status": "active",
            "warranties": [
                {
                    "id": 10,
                    "warranty_type": "manufacturer",
                    "provider": "Samsung India",
                    "start_date": "2023-04-15",
                    "end_date": "2027-04-15",
                    "warranty_notes": "10-year digital inverter compressor warranty included",
                    "status": "active",
                }
            ],
            "service_history": [],
        },
    }

    mock_docs_payload = {
        "success": True,
        "data": [
            {
                "id": 5,
                "appliance_id": 1,
                "title": "Samsung Refrigerator Purchase Invoice",
                "description": "Croma tax invoice for Flat 304",
                "category": "invoice",
                "original_filename": "samsung_fridge_invoice.pdf",
                "file_extension": "pdf",
                "appliance_name": "Samsung French Door Refrigerator",
                "appliance_brand": "Samsung",
                "uploader_name": "Rishi",
                "created_at": "2023-04-16T10:00:00Z",
                "stored_path": "/secret/disk/path.pdf",
            }
        ],
    }

    detail_resp = MagicMock(status_code=200)
    detail_resp.json.return_value = mock_detail_payload

    docs_resp = MagicMock(status_code=200)
    docs_resp.json.return_value = mock_docs_payload

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.side_effect = [detail_resp, docs_resp]

        detail = await fetch_appliance_details("hh_nayana_304", 1)
        assert detail is not None
        assert detail["warranty_status"] == "active"
        assert len(detail["warranties"]) == 1
        assert detail["warranties"][0]["provider"] == "Samsung India"

        docs = await fetch_household_documents("hh_nayana_304", appliance_id=1)
        assert len(docs) == 1
        assert docs[0]["title"] == "Samsung Refrigerator Purchase Invoice"
        assert "stored_path" not in docs[0]


@pytest.mark.asyncio
async def test_document_warranty_node_structured_output():
    """
    Verifies that document_warranty_node combines appliance warranty details
    with uploaded household documents for Flat 304.
    """
    mock_appliance = {
        "id": 1,
        "name": "Samsung French Door Refrigerator",
        "brand": "Samsung",
        "model_number": "RF28R7351SR",
        "serial_number": "SAMS-FRIDGE-9921",
        "location": "Kitchen",
        "status": "active",
        "warranty_status": "active",
    }
    mock_detail = {
        **mock_appliance,
        "warranties": [
            {
                "id": 10,
                "warranty_type": "manufacturer",
                "provider": "Samsung India",
                "start_date": "2023-04-15",
                "end_date": "2027-04-15",
                "warranty_notes": "Compressor covered until 2027",
                "status": "active",
            }
        ],
        "service_history": [],
    }
    mock_docs = [
        {
            "id": 5,
            "appliance_id": 1,
            "title": "Samsung Refrigerator Purchase Invoice",
            "category": "invoice",
            "original_filename": "samsung_fridge_invoice.pdf",
        }
    ]

    mock_analysis = WarrantyDocumentAnalysis(
        appliance_identified="Samsung French Door Refrigerator",
        coverage_status=WarrantyCoverageStatus.ACTIVE,
        expiry_date="2027-04-15",
        provider="Samsung India",
        summary="Active manufacturer warranty with Samsung India valid until 2027-04-15; purchase invoice uploaded.",
        recommended_action="Keep Samsung Refrigerator Purchase Invoice handy when contacting Samsung Care.",
        resident_response="Your Samsung French Door Refrigerator has an active Samsung India warranty valid until 2027-04-15, and the purchase invoice is saved in Documents.",
    )

    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="Is our Samsung refrigerator still under warranty and do we have the invoice?")],
        "household_id": "hh_nayana_304",
        "user_id": "usr_darsh_9921",
        "user_role": "member",
        "request_id": "req_warranty_001",
        "next_step": "DOCUMENT_WARRANTY",
        "routed_specialist": None,
        "appliance_name": "Samsung refrigerator",
        "matched_appliance": None,
        "warranty_details": None,
        "matched_documents": None,
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None,
    }

    mock_llm = RunnableLambda(lambda prompt_val: mock_analysis)

    with patch("app.graph.nodes.warranty.fetch_household_appliances", new_callable=AsyncMock, return_value=[mock_appliance]), \
         patch("app.graph.nodes.warranty.fetch_appliance_details", new_callable=AsyncMock, return_value=mock_detail), \
         patch("app.graph.nodes.warranty.fetch_household_documents", new_callable=AsyncMock, return_value=mock_docs), \
         patch("app.graph.nodes.warranty.get_chat_model") as mock_get_model:

        mock_chat = MagicMock()
        mock_chat.with_structured_output.return_value = mock_llm
        mock_get_model.return_value = mock_chat

        result = await document_warranty_node(state)

        assert result["next_step"] == NextAgentRoute.FINISH.value
        assert result["routed_specialist"] == "document_warranty"
        assert result["warranty_details"]["coverage_status"] == "ACTIVE"
        assert result["warranty_details"]["expiry_date"] == "2027-04-15"
        assert len(result["matched_documents"]) == 1
        assert "2027-04-15" in result["final_response"]


@pytest.mark.asyncio
async def test_document_warranty_node_fallback():
    """
    Verifies graceful fallback using real fetched DB records if the LLM call fails.
    """
    mock_appliance = {
        "id": 2,
        "name": "Kent Grand Plus Water Purifier",
        "brand": "Kent",
        "warranty_status": "expiring_soon",
    }
    mock_detail = {
        **mock_appliance,
        "warranties": [
            {
                "id": 11,
                "warranty_type": "manufacturer",
                "provider": "Kent RO Systems",
                "start_date": "2025-12-20",
                "end_date": "2026-12-20",
                "status": "expiring_soon",
            }
        ],
        "service_history": [],
    }

    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="Check Kent purifier warranty")],
        "household_id": "hh_nayana_304",
        "user_id": "usr_rishi_001",
        "user_role": "admin",
        "request_id": "req_warranty_fallback",
        "next_step": "DOCUMENT_WARRANTY",
        "routed_specialist": None,
        "appliance_name": "Kent purifier",
        "matched_appliance": None,
        "warranty_details": None,
        "matched_documents": None,
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None,
    }

    with patch("app.graph.nodes.warranty.fetch_household_appliances", new_callable=AsyncMock, return_value=[mock_appliance]), \
         patch("app.graph.nodes.warranty.fetch_appliance_details", new_callable=AsyncMock, return_value=mock_detail), \
         patch("app.graph.nodes.warranty.fetch_household_documents", new_callable=AsyncMock, return_value=[]), \
         patch("app.graph.nodes.warranty.get_chat_model", side_effect=RuntimeError("LLM unavailable")):

        result = await document_warranty_node(state)

        assert result["next_step"] == NextAgentRoute.FINISH.value
        assert result["routed_specialist"] == "document_warranty"
        assert result["warranty_details"]["coverage_status"] == "EXPIRING_SOON"
        assert "2026-12-20" in result["final_response"]
