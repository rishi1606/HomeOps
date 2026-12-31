import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableLambda

from app.graph.nodes.operations import operations_finance_node
from app.prompts.operations import OperationsFinanceAnalysis, OperationsFocusArea
from app.graph.state import HouseholdAgentState
from app.prompts.supervisor import NextAgentRoute


@pytest.mark.asyncio
async def test_operations_finance_node_structured_output():
    """
    Verifies that operations_finance_node aggregates finances, maintenance, and tasks
    and populates operations_summary cleanly for Nayana Niwas 304.
    """
    mock_finance = {
        "summary": {"total_unpaid_amount": 9430.0},
        "bills": [
            {"id": 1, "title": "Adani Electricity Bill - Dec 2026", "amount": 4280.0, "status": "unpaid", "due_date": "2027-01-05"},
            {"id": 5, "title": "BMC Municipal Water Cess Q4", "amount": 650.0, "status": "overdue", "due_date": "2026-12-20"},
        ],
        "expenses": [{"id": 1, "title": "BigBasket Groceries", "amount": 3450.0}],
        "subscriptions": [{"id": 1, "name": "JioFiber 300Mbps", "amount": 1179.0, "status": "active"}],
    }
    mock_maint = {
        "upcoming_maintenance_tasks": [],
        "overdue_maintenance_tasks": [],
        "repairs": [{"id": 1, "title": "IFB Microwave Turntable Motor", "status": "assigned", "priority": "high"}],
        "schedules": [],
        "service_providers": [{"id": 1, "name": "Ramesh Sharma", "phone": "+91 98204-55120"}],
    }
    mock_tasks = {
        "metrics": {"pending_count": 2},
        "tasks": [{"id": 1, "title": "Pay December Adani Electricity Bill", "status": "pending", "due_date": "2027-01-04"}],
        "reminders": [{"id": 1, "title": "Electricity Bill Due Reminder", "reminder_date": "2027-01-02"}],
    }

    mock_analysis = OperationsFinanceAnalysis(
        focus_area=OperationsFocusArea.OVERVIEW,
        headline_metric="2 unpaid/overdue bills • 1 open repair • 1 pending task",
        highlights=[
            "Overdue: BMC Municipal Water Cess Q4 (INR 650)",
            "Unpaid: Adani Electricity Bill (INR 4,280 due 2027-01-05)",
            "Open Repair: IFB Microwave Turntable Motor (assigned)",
        ],
        recommended_action="Settle overdue BMC Water Cess INR 650 first.",
        resident_response="You have 2 unpaid/overdue bills (BMC Water Cess INR 650 overdue and Adani Electricity INR 4,280 due Jan 5), 1 assigned repair for the IFB Microwave, and 1 pending bill payment task.",
    )

    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="What unpaid bills, open repairs, and pending tasks do we have?")],
        "household_id": "3",
        "user_id": "usr_rishi",
        "user_role": "admin",
        "request_id": "req_ops_001",
        "next_step": "OPERATIONS_FINANCE",
        "routed_specialist": None,
        "appliance_name": None,
        "matched_appliance": None,
        "warranty_details": None,
        "matched_documents": None,
        "operations_summary": None,
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None,
    }

    mock_llm = RunnableLambda(lambda prompt_val: mock_analysis)

    with patch("app.graph.nodes.operations.fetch_finance_snapshot", new_callable=AsyncMock, return_value=mock_finance), \
         patch("app.graph.nodes.operations.fetch_maintenance_snapshot", new_callable=AsyncMock, return_value=mock_maint), \
         patch("app.graph.nodes.operations.fetch_tasks_snapshot", new_callable=AsyncMock, return_value=mock_tasks), \
         patch("app.graph.nodes.operations.get_chat_model") as mock_get_model:

        mock_chat = MagicMock()
        mock_chat.with_structured_output.return_value = mock_llm
        mock_get_model.return_value = mock_chat

        result = await operations_finance_node(state)

        assert result["next_step"] == NextAgentRoute.FINISH.value
        assert result["routed_specialist"] == "operations_finance"
        assert result["operations_summary"]["counts"]["unpaid_bills"] == 2
        assert result["operations_summary"]["counts"]["open_repairs"] == 1
        assert result["operations_summary"]["counts"]["pending_tasks"] == 1
        assert "4,280" in result["final_response"]


@pytest.mark.asyncio
async def test_operations_finance_node_fallback():
    """Verifies DB-backed graceful fallback if LLM invocation fails."""
    mock_finance = {"bills": [{"title": "Adani Electricity", "amount": 4280, "status": "unpaid"}], "subscriptions": [], "expenses": []}
    mock_maint = {"repairs": [], "service_providers": []}
    mock_tasks = {"tasks": [], "reminders": []}

    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="Any unpaid bills?")],
        "household_id": "3",
        "user_id": "usr_darsh",
        "user_role": "member",
        "request_id": "req_ops_fallback",
        "next_step": "OPERATIONS_FINANCE",
        "routed_specialist": None,
        "appliance_name": None,
        "matched_appliance": None,
        "warranty_details": None,
        "matched_documents": None,
        "operations_summary": None,
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None,
    }

    with patch("app.graph.nodes.operations.fetch_finance_snapshot", new_callable=AsyncMock, return_value=mock_finance), \
         patch("app.graph.nodes.operations.fetch_maintenance_snapshot", new_callable=AsyncMock, return_value=mock_maint), \
         patch("app.graph.nodes.operations.fetch_tasks_snapshot", new_callable=AsyncMock, return_value=mock_tasks), \
         patch("app.graph.nodes.operations.get_chat_model", side_effect=RuntimeError("LLM unavailable")):

        result = await operations_finance_node(state)
        assert result["next_step"] == NextAgentRoute.FINISH.value
        assert result["routed_specialist"] == "operations_finance"
        assert "Adani Electricity" in result["final_response"]
