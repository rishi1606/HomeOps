import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableLambda

from app.graph.nodes.diagnosis import repair_diagnosis_node
from app.prompts.diagnosis import DiagnosticAnalysis, IssueSeverity
from app.graph.state import HouseholdAgentState
from app.prompts.supervisor import NextAgentRoute


@pytest.mark.asyncio
async def test_repair_diagnosis_node_structured_output():
    """
    Verifies that repair_diagnosis_node triages the Kent Grand Plus UV beeping issue,
    sets requires_approval=True, and generates a structured work order.
    """
    mock_appliances = [
        {
            "id": 2,
            "name": "Kent Grand Plus Water Purifier",
            "brand": "Kent",
            "model_number": "KENT-GP-RO-2024",
            "serial_number": "KENT-8849-RO",
            "location": "Kitchen",
            "status": "active",
            "warranty_status": "active"
        }
    ]

    mock_analysis = DiagnosticAnalysis(
        appliance_identified="Kent Grand Plus Water Purifier",
        severity=IssueSeverity.HIGH,
        probable_cause="UV lamp failure coupled with sediment pre-filter restriction",
        safe_diy_steps=[
            "Check that the inlet water supply valve is fully open",
            "Inspect the external sediment bowl for discoloration"
        ],
        requires_technician=True,
        technician_action="Replace 11W UV lamp and clean RO sediment filter",
        diagnosis_summary="UV lamp alert with restricted flow on Kent Grand Plus in Flat 304.",
        resident_response="I analyzed your Kent Grand Plus Purifier. The beeping indicates the UV chamber lamp has failed. We recommend technician service."
    )

    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="Our Kent Grand Plus water purifier has slow water flow and the UV indicator keeps beeping. What is the issue?")],
        "household_id": "hh_nayana_304",
        "user_id": "usr_darsh_9921",
        "user_role": "member",
        "request_id": "req_kent_001",
        "next_step": "REPAIR_DIAGNOSIS",
        "appliance_name": "Kent Grand Plus water purifier",
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None
    }

    mock_llm = RunnableLambda(lambda prompt_val: mock_analysis)

    with patch("app.graph.nodes.diagnosis.fetch_household_appliances", new_callable=AsyncMock) as mock_fetch, \
         patch("app.graph.nodes.diagnosis.get_chat_model") as mock_get_model:

        mock_fetch.return_value = mock_appliances
        mock_chat = MagicMock()
        mock_chat.with_structured_output.return_value = mock_llm
        mock_get_model.return_value = mock_chat

        result = await repair_diagnosis_node(state)

        assert result["next_step"] == NextAgentRoute.FINISH.value
        assert result["requires_approval"] is True
        assert result["proposed_action"]["action_type"] == "TECHNICIAN_DISPATCH"
        assert result["proposed_action"]["severity"] == "HIGH"
        assert "Kent Grand Plus" in result["diagnosis_summary"]
        assert "UV" in result["final_response"]


@pytest.mark.asyncio
async def test_repair_diagnosis_node_fallback():
    """
    Verifies that if the LLM provider times out or fails,
    repair_diagnosis_node falls back gracefully to a safe troubleshooting guide.
    """
    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="Purifier is beeping")],
        "household_id": "hh_nayana_304",
        "user_id": "usr_darsh_9921",
        "user_role": "member",
        "request_id": "req_fallback_001",
        "next_step": "REPAIR_DIAGNOSIS",
        "appliance_name": "Kent Purifier",
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None
    }

    with patch("app.graph.nodes.diagnosis.fetch_household_appliances", new_callable=AsyncMock) as mock_fetch, \
         patch("app.graph.nodes.diagnosis.get_chat_model", side_effect=RuntimeError("Provider timeout")):

        mock_fetch.return_value = []
        result = await repair_diagnosis_node(state)

        assert result["next_step"] == NextAgentRoute.FINISH.value
        assert result["requires_approval"] is True
        assert "UV" in result["final_response"]
        assert result["proposed_action"]["action_type"] == "TECHNICIAN_DISPATCH"
