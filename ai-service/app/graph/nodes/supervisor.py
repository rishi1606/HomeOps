import logging
from typing import Any
from langchain_core.messages import AIMessage, HumanMessage
from app.graph.state import HouseholdAgentState
from app.llm.factory import get_chat_model
from app.prompts.supervisor import supervisor_prompt, SupervisorDecision, NextAgentRoute

logger = logging.getLogger("homeops.graph.nodes.supervisor")


async def supervisor_node(state: HouseholdAgentState) -> dict[str, Any]:
    """
    Supervisor Node: The traffic controller for Nayana Niwas 304.
    
    Reads the resident's inquiry, identifies appliances (Samsung Fridge, Kent Purifier),
    and determines which specialist node to route to next.
    """
    # 1. Extract the latest user message from the state history
    messages = state.get("messages", [])
    user_message = ""
    for msg in reversed(messages):
        if isinstance(msg, HumanMessage) or (hasattr(msg, "type") and msg.type == "human"):
            user_message = msg.content
            break
        elif isinstance(msg, dict) and msg.get("role") == "user":
            user_message = msg.get("content", "")
            break

    # If no message found, fallback to direct finish
    if not user_message:
        return {
            "next_step": NextAgentRoute.FINISH.value,
            "final_response": "I didn't receive an inquiry. How can I help with your household today?"
        }

    # 2. Format recent conversation history (excluding latest user turn) & existing findings
    prior_lines: list[str] = []
    for msg in messages[:-1][-6:]:
        role_label = "Resident" if (isinstance(msg, HumanMessage) or getattr(msg, "type", "") == "human") else "Assistant"
        content = getattr(msg, "content", "") or (msg.get("content", "") if isinstance(msg, dict) else "")
        if content:
            prior_lines.append(f"{role_label}: {content[:240]}")
    conversation_history_str = "\n".join(prior_lines) if prior_lines else "None (new conversation)."

    findings = []
    if state.get("diagnosis_summary"):
        findings.append(f"Diagnosis: {state['diagnosis_summary']}")
    if state.get("appliance_name"):
        findings.append(f"Appliance: {state['appliance_name']}")
    existing_findings_str = "; ".join(findings) if findings else "None yet."

    # 3. Invoke Groq with structured routing output
    try:
        model = get_chat_model()
        structured_model = model.with_structured_output(SupervisorDecision)
        chain = supervisor_prompt | structured_model

        decision: SupervisorDecision = await chain.ainvoke({
            "household_id": state.get("household_id", "unknown_household"),
            "user_role": state.get("user_role", "member"),
            "conversation_history": conversation_history_str,
            "user_message": user_message,
            "existing_findings": existing_findings_str
        })

        logger.info(
            f"Supervisor decided: next_agent={decision.next_agent.value}, appliance={decision.appliance_detected}"
        )

        updates: dict[str, Any] = {
            "next_step": decision.next_agent.value,
        }

        # Save appliance name if detected; clear stale appliance on unrelated new document/bill/operations queries
        if decision.appliance_detected:
            updates["appliance_name"] = decision.appliance_detected
        elif decision.next_agent in (NextAgentRoute.DOCUMENT_WARRANTY, NextAgentRoute.OPERATIONS_FINANCE):
            lower_q = user_message.lower()
            is_followup = any(p in lower_q.split() for p in ("it", "its", "that", "this", "same"))
            if not is_followup:
                updates["appliance_name"] = None

        # If the supervisor resolved it directly (GENERAL_CHAT or FINISH)
        if decision.next_agent in (NextAgentRoute.GENERAL_CHAT, NextAgentRoute.FINISH):
            updates["routed_specialist"] = "general_chat"
            reply_text = (decision.direct_response or "").strip()
            if not reply_text:
                reply_text = (
                    "Hello! I can help you check appliance specs and warranties, search uploaded bills, "
                    "invoices, and manuals, or diagnose appliance issues and log repair tickets. What would you like to check?"
                )
            updates["final_response"] = reply_text
            updates["messages"] = [AIMessage(content=reply_text)]
        elif decision.direct_response:
            updates["final_response"] = decision.direct_response
            updates["messages"] = [AIMessage(content=decision.direct_response)]

        return updates

    except Exception as e:
        logger.error(f"Error in supervisor_node: {str(e)}")
        # Safe fallback: Gracefully finish rather than crashing the workflow
        fallback_msg = "I am ready to help manage your household appliances. What would you like to check?"
        return {
            "next_step": NextAgentRoute.FINISH.value,
            "final_response": fallback_msg,
            "messages": [AIMessage(content=fallback_msg)]
        }