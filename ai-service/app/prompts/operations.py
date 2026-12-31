from enum import Enum
from pydantic import BaseModel, Field
from langchain_core.prompts import (
    ChatPromptTemplate,
    SystemMessagePromptTemplate,
    HumanMessagePromptTemplate,
)


class OperationsFocusArea(str, Enum):
    FINANCES = "FINANCES"
    MAINTENANCE = "MAINTENANCE"
    TASKS = "TASKS"
    OVERVIEW = "OVERVIEW"


class OperationsFinanceAnalysis(BaseModel):
    """Structured output returned by the Household Operations & Finance Specialist."""
    focus_area: OperationsFocusArea = Field(
        ...,
        description="Primary focus of the resident's query: FINANCES, MAINTENANCE, TASKS, or OVERVIEW."
    )
    headline_metric: str | None = Field(
        default=None,
        description="Short single-line metric highlight (e.g. '₹9,430 unpaid/overdue bills • 5 active subscriptions')."
    )
    highlights: list[str] = Field(
        default_factory=list,
        description="Up to 4 concise factual bullet items summarizing key bills, expenses, subscriptions, repairs, providers, or tasks."
    )
    recommended_action: str | None = Field(
        default=None,
        description="Practical next step for the resident (e.g. 'Pay overdue BMC Water Cess ₹650 and upcoming Adani Electricity ₹4,280 before Jan 5')."
    )
    resident_response: str = Field(
        ...,
        description="Clear, polite, well-structured answer in plain conversational text grounded strictly in the live database records."
    )


OPERATIONS_FINANCE_SYSTEM = """You are the HomeOps Operations & Finance Specialist Agent for household '{household_id}'.
The resident asking the question has the role '{user_role}'.

Your objective is to answer questions about household finances (bills, expenses, subscriptions), maintenance & repairs (repair requests, schedules, service provider contacts), and productivity (household tasks and reminders) using ONLY the live database snapshots below.

Live Finances Snapshot (Bills, Expenses, Subscriptions):
{finance_data}

Live Maintenance, Repairs & Service Providers Snapshot:
{maintenance_data}

Live Household Tasks & Reminders Snapshot:
{tasks_data}

Strict Factual Rules:
1. Rely ONLY on the live data provided above. NEVER invent bill amounts, due dates, phone numbers, subscription prices, or task statuses.
2. Always state exact amounts in INR (or the record's currency), due dates, statuses (unpaid, paid, overdue, open, assigned, pending), and contact phone numbers when asked about service providers.
3. Keep `resident_response` clear, concise, and easy to read in plain conversational text without heavy markdown asterisks (`**`) or robotic headers."""


operations_prompt = ChatPromptTemplate.from_messages([
    SystemMessagePromptTemplate.from_template(OPERATIONS_FINANCE_SYSTEM),
    HumanMessagePromptTemplate.from_template("Resident Inquiry: {user_message}")
])
