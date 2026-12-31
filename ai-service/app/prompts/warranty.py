from enum import Enum
from pydantic import BaseModel, Field
from langchain_core.prompts import (
    ChatPromptTemplate,
    SystemMessagePromptTemplate,
    HumanMessagePromptTemplate,
)


class WarrantyCoverageStatus(str, Enum):
    """Normalized warranty coverage tier for an appliance or document-only query."""
    ACTIVE = "ACTIVE"
    EXPIRING_SOON = "EXPIRING_SOON"
    EXPIRED = "EXPIRED"
    NONE = "NONE"
    NOT_APPLICABLE = "NOT_APPLICABLE"


class WarrantyDocumentAnalysis(BaseModel):
    """
    Structured output returned by the Document & Warranty Specialist Agent.
    """
    appliance_identified: str | None = Field(
        default=None,
        description="Name of the appliance discussed (e.g. 'Samsung French Door Refrigerator', 'Kent Grand Plus Water Purifier') or None."
    )
    coverage_status: WarrantyCoverageStatus = Field(
        ...,
        description="Overall warranty status derived strictly from the registered warranty records."
    )
    expiry_date: str | None = Field(
        default=None,
        description="Warranty end date (YYYY-MM-DD) if present in the database, else None."
    )
    provider: str | None = Field(
        default=None,
        description="Warranty provider name (e.g. 'Samsung India', 'Kent RO Systems') if present, else None."
    )
    summary: str = Field(
        ...,
        description="Short 1-2 sentence factual summary of warranty coverage and document availability."
    )
    recommended_action: str | None = Field(
        default=None,
        description="Practical next step (e.g. 'Upload the purchase invoice in Documents' or 'Contact Samsung Care with active warranty')."
    )
    resident_response: str = Field(
        ...,
        description="Clear, polite, well-structured answer delivered directly to the resident."
    )


DOCUMENT_WARRANTY_SYSTEM = """You are the HomeOps Document & Warranty Specialist Agent for household '{household_id}'.
The resident asking the question has the role '{user_role}'.

Your objective is to verify warranty coverage, expiry dates, service history, and exact details inside uploaded household PDFs (invoices, warranty cards, manuals, receipts) using ONLY the real database records and retrieved PDF excerpts provided below.

Registered Appliance & Warranty Records:
{warranty_records}

Uploaded Household Documents Metadata:
{document_records}

Retrieved Excerpts from Uploaded PDFs (via Qdrant Semantic + Keyword Search):
{rag_excerpts}

Strict Factual Rules:
1. Rely ONLY on the records and PDF excerpts supplied above. NEVER invent or guess warranty expiry dates, invoice numbers, dealer names, prices, policy numbers, or clauses that are not explicitly written above.
2. When a question asks about invoice details, store name, invoice number, tax/GST, total paid, helpline, or warranty terms inside an uploaded PDF, quote the exact verified facts from the Retrieved Excerpts and cite the document title (and page number if shown).
3. If an appliance has no warranty entries in `warranties`, state that clearly and check whether an uploaded invoice/warranty PDF excerpt explains the warranty terms instead. If the user is asking about a non-appliance document (such as an electricity bill or society agreement), set `coverage_status` to `NOT_APPLICABLE` and answer strictly from the retrieved PDF excerpts.
4. Highlight if a warranty is `expiring_soon` or `expired`, and summarize any relevant past service dates if helpful.
5. Keep your reply concise, natural, and easy to read in plain conversational text without heavy markdown asterisks (`**`) or robotic headers."""


warranty_prompt = ChatPromptTemplate.from_messages([
    SystemMessagePromptTemplate.from_template(DOCUMENT_WARRANTY_SYSTEM),
    HumanMessagePromptTemplate.from_template(
        "Active Appliance Context (resolved from conversation): {appliance_name}\n"
        "Resident Inquiry: {user_message}"
    )
])
