import logging
from typing import Any
from langgraph.graph import StateGraph, START, END
from app.graph.state import HouseholdAgentState
from app.graph.nodes.supervisor import supervisor_node
from app.graph.nodes.appliance import appliance_specialist_node
from app.graph.nodes.diagnosis import repair_diagnosis_node
from app.graph.nodes.warranty import document_warranty_node
from app.graph.nodes.operations import operations_finance_node
from app.prompts.supervisor import NextAgentRoute

logger = logging.getLogger("homeops.graph.workflow")


# ==============================================================================
# Specialist Nodes
# ==============================================================================


# ==============================================================================
# Conditional Edge Router Function
# Reads state['next_step'] to determine the next node.
# ==============================================================================

def route_supervisor_decision(state: HouseholdAgentState) -> str:
    """
    Directs the workflow based on the Supervisor's structured decision.
    """
    next_step = state.get("next_step", NextAgentRoute.FINISH.value)

    if next_step == NextAgentRoute.APPLIANCE_SPECIALIST.value:
        return "appliance_specialist"
    elif next_step == NextAgentRoute.REPAIR_DIAGNOSIS.value:
        return "repair_diagnosis"
    elif next_step == NextAgentRoute.DOCUMENT_WARRANTY.value:
        return "document_warranty"
    elif next_step == NextAgentRoute.OPERATIONS_FINANCE.value:
        return "operations_finance"
    else:
        # Default for GENERAL_CHAT, FINISH, or any unrecognized route
        return END


# ==============================================================================
# Build & Compile the LangGraph Workflow
# ==============================================================================

def create_household_graph():
    """
    Assembles the HomeOps multi-agent LangGraph workflow.
    """
    workflow = StateGraph(HouseholdAgentState)

    # 1. Add all nodes
    workflow.add_node("supervisor", supervisor_node)
    workflow.add_node("appliance_specialist", appliance_specialist_node)
    workflow.add_node("repair_diagnosis", repair_diagnosis_node)
    workflow.add_node("document_warranty", document_warranty_node)
    workflow.add_node("operations_finance", operations_finance_node)

    # 2. Define starting entry point
    workflow.add_edge(START, "supervisor")

    # 3. Add conditional routing out of the Supervisor node
    workflow.add_conditional_edges(
        "supervisor",
        route_supervisor_decision,
        {
            "appliance_specialist": "appliance_specialist",
            "repair_diagnosis": "repair_diagnosis",
            "document_warranty": "document_warranty",
            "operations_finance": "operations_finance",
            END: END
        }
    )

    # 4. Connect specialist nodes back to END (ready to respond to resident)
    workflow.add_edge("appliance_specialist", END)
    workflow.add_edge("repair_diagnosis", END)
    workflow.add_edge("document_warranty", END)
    workflow.add_edge("operations_finance", END)

    # 5. Compile into an executable graph
    return workflow.compile()


# Global compiled graph singleton
household_graph = create_household_graph()