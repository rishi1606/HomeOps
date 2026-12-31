import asyncio
import json
import logging
from typing import Any
from langchain_core.messages import AIMessage, HumanMessage

from app.graph.state import HouseholdAgentState
from app.llm.factory import get_chat_model
from app.prompts.operations import (
    operations_prompt,
    OperationsFinanceAnalysis,
    OperationsFocusArea,
)
from app.prompts.supervisor import NextAgentRoute
from app.tools.operations import (
    fetch_finance_snapshot,
    fetch_maintenance_snapshot,
    fetch_tasks_snapshot,
)

logger = logging.getLogger("homeops.graph.nodes.operations")


def _extract_user_message(state: HouseholdAgentState) -> str:
    for msg in reversed(state.get("messages", [])):
        if isinstance(msg, HumanMessage) or (hasattr(msg, "type") and msg.type == "human"):
            return msg.content
        if isinstance(msg, dict) and msg.get("role") == "user":
            return msg.get("content", "")
    return ""


def _build_ui_summary(
    focus_area: str,
    headline_metric: str | None,
    highlights: list[str],
    recommended_action: str | None,
    finance: dict[str, Any],
    maintenance: dict[str, Any],
    tasks: dict[str, Any],
) -> dict[str, Any]:
    bills = finance.get("bills") or []
    unpaid_bills = [b for b in bills if b.get("status") in ("unpaid", "overdue")]
    subs = [s for s in (finance.get("subscriptions") or []) if s.get("status") == "active"]
    repairs = maintenance.get("repairs") or []
    open_repairs = [r for r in repairs if r.get("status") not in ("completed", "cancelled")]
    providers = maintenance.get("service_providers") or []
    task_items = tasks.get("tasks") or []
    open_tasks = [t for t in task_items if t.get("status") in ("pending", "in_progress")]

    return {
        "focus_area": focus_area,
        "headline_metric": headline_metric,
        "highlights": highlights[:4],
        "recommended_action": recommended_action,
        "counts": {
            "unpaid_bills": len(unpaid_bills),
            "active_subscriptions": len(subs),
            "open_repairs": len(open_repairs),
            "pending_tasks": len(open_tasks),
            "service_providers": len(providers),
        },
    }


async def operations_finance_node(state: HouseholdAgentState) -> dict[str, Any]:
    """
    Household Operations & Finance Specialist Node.

    Concurrently loads live Finances, Maintenance/Repairs/Providers, and Tasks/Reminders
    from the internal Node.js APIs and formulates a verified, fact-based reply.
    """
    household_id = state.get("household_id", "")
    user_role = state.get("user_role", "member")
    user_message = _extract_user_message(state)

    finance_data, maintenance_data, tasks_data = await asyncio.gather(
        fetch_finance_snapshot(household_id),
        fetch_maintenance_snapshot(household_id),
        fetch_tasks_snapshot(household_id),
    )

    try:
        model = get_chat_model()
        structured_model = model.with_structured_output(OperationsFinanceAnalysis)
        chain = operations_prompt | structured_model

        analysis: OperationsFinanceAnalysis = await chain.ainvoke({
            "household_id": household_id,
            "user_role": user_role,
            "finance_data": json.dumps(finance_data, indent=2, default=str),
            "maintenance_data": json.dumps(maintenance_data, indent=2, default=str),
            "tasks_data": json.dumps(tasks_data, indent=2, default=str),
            "user_message": user_message,
        })

        ui_summary = _build_ui_summary(
            focus_area=analysis.focus_area.value,
            headline_metric=analysis.headline_metric,
            highlights=analysis.highlights,
            recommended_action=analysis.recommended_action,
            finance=finance_data,
            maintenance=maintenance_data,
            tasks=tasks_data,
        )

        logger.info(
            "Operations & Finance specialist resolved query for household %s (focus=%s)",
            household_id,
            analysis.focus_area.value,
        )

        return {
            "routed_specialist": "operations_finance",
            "operations_summary": ui_summary,
            "final_response": analysis.resident_response,
            "messages": [AIMessage(content=analysis.resident_response)],
            "next_step": NextAgentRoute.FINISH.value,
        }

    except Exception as exc:
        logger.error("Error in operations_finance_node: %s", str(exc))

        unpaid_bills = [
            b for b in (finance_data.get("bills") or []) if b.get("status") in ("unpaid", "overdue")
        ]
        open_repairs = [
            r for r in (maintenance_data.get("repairs") or []) if r.get("status") not in ("completed", "cancelled")
        ]
        open_tasks = [
            t for t in (tasks_data.get("tasks") or []) if t.get("status") in ("pending", "in_progress")
        ]
        highlights = []
        if unpaid_bills:
            highlights.append(
                f"Unpaid/overdue bills: " + ", ".join(f"{b['title']} (INR {b['amount']})" for b in unpaid_bills[:3])
            )
        if open_repairs:
            highlights.append(
                f"Open repairs: " + ", ".join(f"{r['title']} ({r['status']})" for r in open_repairs[:3])
            )
        if open_tasks:
            highlights.append(
                f"Pending tasks: " + ", ".join(t["title"] for t in open_tasks[:3])
            )

        fallback_reply = (
            "Here is the latest summary from your household records:\n\n" + "\n".join(f"- {h}" for h in highlights)
            if highlights
            else f"No pending bills, repairs, or tasks were found for household {household_id}."
        )

        return {
            "routed_specialist": "operations_finance",
            "operations_summary": _build_ui_summary(
                focus_area=OperationsFocusArea.OVERVIEW.value,
                headline_metric=None,
                highlights=highlights,
                recommended_action=None,
                finance=finance_data,
                maintenance=maintenance_data,
                tasks=tasks_data,
            ),
            "final_response": fallback_reply,
            "messages": [AIMessage(content=fallback_reply)],
            "next_step": NextAgentRoute.FINISH.value,
        }
