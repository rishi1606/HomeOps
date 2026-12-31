from typing import Annotated, Any
from typing_extensions import TypedDict
from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages


class HouseholdAgentState(TypedDict):
    """
    The shared state (work order) that flows between nodes in the HomeOps LangGraph workflow.
    
    HomeOps Scenario:
    - Anchors trusted context for Nayana Niwas 304 (household_id, user_id, role).
    - Preserves conversation history between Darsh and the agents.
    - Stores intermediate specialist findings (appliance details, diagnosis, warranty coverage).
    """

    # 1. Conversation History (Uses the add_messages reducer so new messages append instead of overwriting)
    messages: Annotated[list[BaseMessage], add_messages]

    # 2. Trusted Context (Supplied by Node.js, immutable across all agents)
    household_id: str
    user_id: str
    user_role: str

    # 3. Request Metadata
    request_id: str

    # 4. Supervisor Routing State
    # Tells LangGraph which specialist agent should act next:
    # e.g., 'appliance_specialist', 'repair_diagnosis', 'document_warranty', or 'FINISH'
    next_step: str

    # 5. Domain Findings (Populated by specialists as they work)
    routed_specialist: str | None
    appliance_name: str | None
    matched_appliance: dict[str, Any] | None
    warranty_details: dict[str, Any] | None
    matched_documents: list[dict[str, Any]] | None
    operations_summary: dict[str, Any] | None
    diagnosis_summary: str | None
    requires_approval: bool
    proposed_action: dict[str, Any] | None

    # 6. Final Clean Reply to Resident
    final_response: str | None