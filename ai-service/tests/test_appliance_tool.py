import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from langchain_core.messages import HumanMessage, AIMessage
from langchain_core.runnables import RunnableLambda

from app.tools.appliances import fetch_household_appliances, get_household_appliances
from app.graph.nodes.appliance import appliance_specialist_node
from app.graph.state import HouseholdAgentState
from app.prompts.supervisor import NextAgentRoute


@pytest.mark.asyncio
async def test_fetch_household_appliances_sanitization():
    """
    Verifies that fetch_household_appliances correctly queries the internal API
    and shapes/sanitizes MySQL appliance records for Nayana Niwas 304.
    """
    mock_raw_data = {
        "success": True,
        "data": [
            {
                "id": 1,
                "household_id": 101,
                "name": "Samsung French Door Refrigerator",
                "brand": "Samsung",
                "model_number": "RF28R7351SR",
                "serial_number": "SAMS-FRIDGE-9921",
                "location": "Kitchen",
                "status": "active",
                "warranty_status": "active",
                "purchase_date": "2023-04-15",
                "purchase_price": 85000.0,
                "currency": "INR",
                "internal_hidden_field": "secret_data"
            }
        ]
    }

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = mock_raw_data

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_response

        appliances = await fetch_household_appliances(household_id="hh_nayana_304", search="Samsung")

        assert len(appliances) == 1
        app = appliances[0]
        assert app["name"] == "Samsung French Door Refrigerator"
        assert app["brand"] == "Samsung"
        assert app["model_number"] == "RF28R7351SR"
        assert app["serial_number"] == "SAMS-FRIDGE-9921"
        assert app["location"] == "Kitchen"
        assert app["warranty_status"] == "active"
        # Verify unneeded fields were stripped
        assert "internal_hidden_field" not in app


@pytest.mark.asyncio
async def test_appliance_specialist_node_execution():
    """
    Verifies that appliance_specialist_node fetches appliance data
    and produces a verified response for Darsh in Flat 304.
    """
    mock_appliances = [
        {
            "id": 1,
            "name": "Samsung French Door Refrigerator",
            "brand": "Samsung",
            "model_number": "RF28R7351SR",
            "serial_number": "SAMS-FRIDGE-9921",
            "location": "Kitchen",
            "status": "active",
            "warranty_status": "active"
        }
    ]

    mock_llm = RunnableLambda(
        lambda prompt_val: AIMessage(
            content="The Samsung French Door Refrigerator in Flat 304 has model number RF28R7351SR and serial number SAMS-FRIDGE-9921."
        )
    )

    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="What is the model number of our Samsung refrigerator?")],
        "household_id": "hh_nayana_304",
        "user_id": "usr_darsh_9921",
        "user_role": "member",
        "request_id": "req_test_001",
        "next_step": "APPLIANCE_SPECIALIST",
        "appliance_name": "Samsung refrigerator",
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None
    }

    with patch("app.graph.nodes.appliance.fetch_household_appliances", new_callable=AsyncMock) as mock_fetch, \
         patch("app.graph.nodes.appliance.get_chat_model", return_value=mock_llm):

        mock_fetch.return_value = mock_appliances
        result = await appliance_specialist_node(state)

        assert result["next_step"] == NextAgentRoute.FINISH.value
        assert "RF28R7351SR" in result["final_response"]
        assert "SAMS-FRIDGE-9921" in result["final_response"]
