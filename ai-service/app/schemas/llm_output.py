from enum import Enum
from pydantic import BaseModel, Field


class QueryIntent(str, Enum):
    """
    Classifies what kind of household inquiry the resident is making.
    HomeOps Scenario:
    - Darsh asking how to clean the Kent Purifier -> MAINTENANCE_INQUIRY
    - Rishi asking for the Samsung Refrigerator model number -> APPLIANCE_INFO
    - Asking when the warranty ends -> WARRANTY_DOCUMENT
    """
    MAINTENANCE_INQUIRY = "MAINTENANCE_INQUIRY"
    APPLIANCE_INFO = "APPLIANCE_INFO"
    WARRANTY_DOCUMENT = "WARRANTY_DOCUMENT"
    GENERAL_QUERY = "GENERAL_QUERY"
    UNKNOWN = "UNKNOWN"


class ActionType(str, Enum):
    """
    Actionable next step that the frontend can present to the user.
    """
    SCHEDULE_MAINTENANCE = "SCHEDULE_MAINTENANCE"
    ORDER_PART = "ORDER_PART"
    VIEW_WARRANTY = "VIEW_WARRANTY"
    DOWNLOAD_MANUAL = "DOWNLOAD_MANUAL"
    NONE = "NONE"


class HouseholdQueryAnalysis(BaseModel):
    """
    Strongly-typed structured output returned by Groq/LLM.
    
    Security note:
    Does NOT contain user_id, household_id or authorization decisions.
    Those come exclusively from trusted Node.js session context.
    """
    intent: QueryIntent = Field(
        ...,
        description="The primary classification of the user's inquiry."
    )
    summary: str = Field(
        ...,
        description="A concise 1-sentence summary of what the user is asking."
    )
    appliance_mentioned: str | None = Field(
        default=None,
        description="Name of the appliance referenced (e.g., 'Samsung Refrigerator', 'Kent Water Purifier') or None."
    )
    requires_action: bool = Field(
        default=False,
        description="True if this query requires a follow-up action (like scheduling repair or replacing filter)."
    )
    action_type: ActionType = Field(
        default=ActionType.NONE,
        description="The specific type of action recommended, or NONE."
    )
    suggested_reply: str = Field(
        ...,
        description="A helpful, professional response to the resident based on the inquiry."
    )