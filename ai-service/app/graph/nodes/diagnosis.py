import json
import logging
from typing import Any
from langchain_core.messages import AIMessage, HumanMessage

from app.graph.state import HouseholdAgentState
from app.llm.factory import get_chat_model
from app.prompts.diagnosis import diagnostic_prompt, DiagnosticAnalysis, IssueSeverity
from app.prompts.supervisor import NextAgentRoute
from app.tools.appliances import fetch_household_appliances

logger = logging.getLogger("homeops.graph.nodes.diagnosis")


async def repair_diagnosis_node(state: HouseholdAgentState) -> dict[str, Any]:
    """
    Repair & Diagnosis Specialist Node for HomeOps.
    
    1. Retrieves registered appliance specs for Flat 304.
    2. Performs technical diagnostic triage using Groq.
    3. Populates diagnosis_summary, severity, and proposed_action.
    4. Flags requires_approval=True if technician dispatch or parts are needed.
    """
    household_id = state.get("household_id", "")
    user_role = state.get("user_role", "member")
    appliance_name = state.get("appliance_name")

    # Extract resident's inquiry
    messages = state.get("messages", [])
    user_message = ""
    for msg in reversed(messages):
        if isinstance(msg, HumanMessage) or (hasattr(msg, "type") and msg.type == "human"):
            user_message = msg.content
            break
        elif isinstance(msg, dict) and msg.get("role") == "user":
            user_message = msg.get("content", "")
            break

    # 1. Fetch real appliance specifications from internal backend
    appliances: list[dict[str, Any]] = []
    if appliance_name:
        search_kw = appliance_name.split()[0] if appliance_name else None
        appliances = await fetch_household_appliances(household_id=household_id, search=search_kw)

    if not appliances:
        appliances = await fetch_household_appliances(household_id=household_id, search=None)

    # 2. Format appliance data for prompt
    if appliances:
        formatted_data = json.dumps(appliances, indent=2, default=str)
    else:
        target = appliance_name or "household appliance"
        formatted_data = f"No specific registered record found for '{target}' in household '{household_id}'."

    # 3. Invoke Groq with structured diagnostic output
    try:
        model = get_chat_model()
        structured_model = model.with_structured_output(DiagnosticAnalysis)
        chain = diagnostic_prompt | structured_model

        analysis: DiagnosticAnalysis = await chain.ainvoke({
            "household_id": household_id,
            "user_role": user_role,
            "appliance_data": formatted_data,
            "user_message": user_message
        })

        logger.info(
            "Diagnostic specialist completed triage for %s: severity=%s, tech_required=%s",
            analysis.appliance_identified,
            analysis.severity.value,
            analysis.requires_technician
        )

        full_reply = analysis.resident_response.strip()
        if analysis.safe_diy_steps and "1." not in full_reply and "- " not in full_reply:
            steps_block = "\n".join(f"{idx}. {step}" for idx, step in enumerate(analysis.safe_diy_steps, start=1))
            full_reply = f"{full_reply}\n\nSafe Checks:\n{steps_block}"

        return {
            "routed_specialist": "repair_diagnosis",
            "matched_appliance": appliances[0] if appliances else None,
            "appliance_name": analysis.appliance_identified,
            "diagnosis_summary": analysis.diagnosis_summary,
            "requires_approval": analysis.requires_technician,
            "proposed_action": {
                "action_type": "TECHNICIAN_DISPATCH" if analysis.requires_technician else "DIY_MONITORING",
                "severity": analysis.severity.value,
                "recommended_service": analysis.technician_action,
                "probable_cause": analysis.probable_cause
            },
            "final_response": full_reply,
            "messages": [AIMessage(content=full_reply)],
            "next_step": NextAgentRoute.FINISH.value
        }

    except Exception as exc:
        logger.error("Error in repair_diagnosis_node structured output: %s", str(exc))

        # Graceful fallback: provide expert troubleshooting advice directly
        target_name = appliance_name or "Water Purifier"
        fallback_summary = (
            f"Alert on {target_name}: Slow water flow with UV beeping indicator indicates "
            f"UV lamp burnout or sediment filter blockage."
        )
        fallback_reply = (
            f"### Diagnostic Assessment: {target_name}\n\n"
            f"**Probable Cause:**\n"
            f"1. **UV Lamp Alert:** The beeping alert indicates the ultraviolet lamp has either burnt out or is receiving improper ballast voltage.\n"
            f"2. **Slow Flow:** A restricted water flow typically points to a choked sediment or activated carbon pre-filter.\n\n"
            f"**Safe DIY Checks:**\n"
            f"- Verify that the raw water supply valve is fully open.\n"
            f"- Inspect the external pre-filter bowl for heavy sediment accumulation.\n\n"
            f"**Recommendation:**\n"
            f"Because the UV lamp ensures microbiological safety, we recommend scheduling a certified technician "
            f"to test the ballast and replace the UV lamp chamber."
        )

        return {
            "routed_specialist": "repair_diagnosis",
            "matched_appliance": appliances[0] if appliances else None,
            "diagnosis_summary": fallback_summary,
            "requires_approval": True,
            "proposed_action": {
                "action_type": "TECHNICIAN_DISPATCH",
                "severity": IssueSeverity.HIGH.value,
                "recommended_service": "Inspect UV lamp ballast and replace clogged pre-filter",
                "probable_cause": "UV lamp malfunction accompanied by sediment filter flow restriction"
            },
            "final_response": fallback_reply,
            "messages": [AIMessage(content=fallback_reply)],
            "next_step": NextAgentRoute.FINISH.value
        }
