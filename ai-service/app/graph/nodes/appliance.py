import json
import logging
from typing import Any
from langchain_core.messages import AIMessage, HumanMessage

from app.graph.state import HouseholdAgentState
from app.llm.factory import get_chat_model
from app.prompts.appliance import appliance_prompt
from app.prompts.supervisor import NextAgentRoute
from app.tools.appliances import fetch_household_appliances

logger = logging.getLogger("homeops.graph.nodes.appliance")


async def appliance_specialist_node(state: HouseholdAgentState) -> dict[str, Any]:
    """
    Appliance Specialist Node for HomeOps.
    
    1. Reads household context and detected appliance from state.
    2. Invokes fetch_household_appliances() via internal Node.js REST API.
    3. Prompts the LLM to format a verified, fact-based response.
    4. Updates final_response and marks next_step as FINISH.
    """
    household_id = state.get("household_id", "")
    user_role = state.get("user_role", "member")
    appliance_name = state.get("appliance_name")

    # Extract the user's inquiry text
    messages = state.get("messages", [])
    user_message = ""
    for msg in reversed(messages):
        if isinstance(msg, HumanMessage) or (hasattr(msg, "type") and msg.type == "human"):
            user_message = msg.content
            break
        elif isinstance(msg, dict) and msg.get("role") == "user":
            user_message = msg.get("content", "")
            break

    # 1. Fetch appliances from internal backend
    appliances: list[dict[str, Any]] = []
    if appliance_name:
        # Search using the primary keyword (e.g. "Samsung" from "Samsung refrigerator")
        first_word = appliance_name.split()[0] if appliance_name else None
        appliances = await fetch_household_appliances(household_id=household_id, search=first_word)

    # Fall back to all household appliances if targeted search found no matches
    if not appliances:
        appliances = await fetch_household_appliances(household_id=household_id, search=None)

    # 2. Serialize appliance records for prompt injection
    if appliances:
        formatted_data = json.dumps(appliances, indent=2, default=str)
    else:
        formatted_data = f"No appliances currently registered in the database for household '{household_id}'."

    # 3. Invoke LLM to generate verified, fact-based response
    try:
        model = get_chat_model()
        chain = appliance_prompt | model
        response = await chain.ainvoke({
            "household_id": household_id,
            "user_role": user_role,
            "appliance_data": formatted_data,
            "user_message": user_message
        })

        answer = response.content if hasattr(response, "content") else str(response)

        logger.info(
            "Appliance specialist formulated answer for household %s (%d appliances in registry)",
            household_id,
            len(appliances)
        )

        return {
            "routed_specialist": "appliance_specialist",
            "matched_appliance": appliances[0] if appliances else None,
            "final_response": answer,
            "messages": [AIMessage(content=answer)],
            "next_step": NextAgentRoute.FINISH.value
        }

    except Exception as exc:
        logger.error("Error in appliance_specialist_node: %s", str(exc))
        # Graceful fallback: produce direct response from fetched data if LLM call fails
        if appliances:
            lines = [
                f"- **{a.get('name')}** (Brand: {a.get('brand')}, Model: {a.get('model_number')}, Serial: {a.get('serial_number')}, Location: {a.get('location')})"
                for a in appliances
            ]
            fallback_text = (
                f"Here are the appliances registered for household {household_id}:\n"
                + "\n".join(lines)
            )
        else:
            fallback_text = f"I could not find any registered appliances for household {household_id}."

        return {
            "routed_specialist": "appliance_specialist",
            "matched_appliance": appliances[0] if appliances else None,
            "final_response": fallback_text,
            "messages": [AIMessage(content=fallback_text)],
            "next_step": NextAgentRoute.FINISH.value
        }
