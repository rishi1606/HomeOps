import logging
from typing import Any
import httpx
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from app.core.config import Settings
from app.tools.appliances import _clean_date

logger = logging.getLogger("homeops.tools.warranties")
settings = Settings()


class ApplianceWarrantyInput(BaseModel):
    """Input schema for fetching detailed warranty and service records of a single appliance."""
    household_id: str = Field(
        description="The household ID (e.g. 'hh_nayana_304' or '1')."
    )
    appliance_id: int = Field(
        description="The numeric ID of the registered appliance."
    )


class HouseholdDocumentsInput(BaseModel):
    """Input schema for querying uploaded household documents (invoices, warranty cards, manuals)."""
    household_id: str = Field(
        description="The household ID (e.g. 'hh_nayana_304' or '1')."
    )
    search: str | None = Field(
        default=None,
        description="Optional keyword matching document title or filename (e.g. 'Samsung', 'Kent', 'invoice')."
    )
    category: str | None = Field(
        default=None,
        description="Optional document category filter: 'invoice', 'warranty', 'manual', 'receipt', etc."
    )
    appliance_id: int | None = Field(
        default=None,
        description="Optional appliance ID to filter linked documents."
    )


async def fetch_appliance_details(
    household_id: str,
    appliance_id: int
) -> dict[str, Any] | None:
    """
    Fetches full appliance details (including warranties & service_history)
    from the internal Node.js API.
    """
    url = (
        f"{settings.NODE_BACKEND_URL.rstrip('/')}/api/internal/households/"
        f"{household_id}/appliances/{appliance_id}"
    )
    headers = {
        "X-Service-Key": settings.AI_SERVICE_SECRET,
        "Accept": "application/json"
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=headers)

            if response.status_code == 200:
                payload = response.json()
                raw = payload.get("data")
                if not raw:
                    return None

                warranties = [
                    {
                        "id": w.get("id"),
                        "warranty_type": w.get("warranty_type"),
                        "provider": w.get("provider"),
                        "start_date": _clean_date(w.get("start_date")),
                        "end_date": _clean_date(w.get("end_date")),
                        "warranty_notes": w.get("warranty_notes"),
                        "status": w.get("status")
                    }
                    for w in raw.get("warranties", [])
                ]

                service_history = [
                    {
                        "id": s.get("id"),
                        "service_date": _clean_date(s.get("service_date")),
                        "service_type": s.get("service_type"),
                        "service_provider": s.get("service_provider"),
                        "description": s.get("description"),
                        "service_cost": s.get("service_cost"),
                        "currency": s.get("currency", "INR"),
                        "next_service_date": _clean_date(s.get("next_service_date"))
                    }
                    for s in raw.get("service_history", [])
                ]

                logger.info(
                    "Fetched details for appliance %s in household %s (%d warranties, %d services)",
                    appliance_id,
                    household_id,
                    len(warranties),
                    len(service_history)
                )

                return {
                    "id": raw.get("id"),
                    "name": raw.get("name"),
                    "brand": raw.get("brand"),
                    "model_number": raw.get("model_number"),
                    "serial_number": raw.get("serial_number"),
                    "category_name": raw.get("category_name"),
                    "location": raw.get("location"),
                    "status": raw.get("status"),
                    "warranty_status": raw.get("overall_warranty_status", "none"),
                    "purchase_date": _clean_date(raw.get("purchase_date")),
                    "purchase_price": raw.get("purchase_price"),
                    "currency": raw.get("currency", "INR"),
                    "warranties": warranties,
                    "service_history": service_history
                }

            logger.warning(
                "Internal appliance detail API returned HTTP %d for household %s, appliance %s",
                response.status_code,
                household_id,
                appliance_id
            )
            return None

    except httpx.RequestError as exc:
        logger.error("Failed to fetch appliance details from %s: %s", url, str(exc))
        return None


async def fetch_household_documents(
    household_id: str,
    search: str | None = None,
    category: str | None = None,
    appliance_id: int | None = None,
    limit: int = 50
) -> list[dict[str, Any]]:
    """
    Fetches uploaded document metadata (invoices, warranty cards, manuals, receipts)
    from the internal Node.js API.
    """
    url = f"{settings.NODE_BACKEND_URL.rstrip('/')}/api/internal/households/{household_id}/documents"
    headers = {
        "X-Service-Key": settings.AI_SERVICE_SECRET,
        "Accept": "application/json"
    }
    params: dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["search"] = search.strip()
    if category and category.strip():
        params["category"] = category.strip().lower()
    if appliance_id is not None:
        params["applianceId"] = appliance_id

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=headers, params=params)

            if response.status_code == 200:
                payload = response.json()
                raw_docs = payload.get("data", [])

                sanitized_docs = [
                    {
                        "id": doc.get("id"),
                        "appliance_id": doc.get("appliance_id"),
                        "title": doc.get("title"),
                        "description": doc.get("description"),
                        "category": doc.get("category"),
                        "original_filename": doc.get("original_filename"),
                        "file_extension": doc.get("file_extension"),
                        "appliance_name": doc.get("appliance_name"),
                        "appliance_brand": doc.get("appliance_brand"),
                        "uploader_name": doc.get("uploader_name"),
                        "created_at": str(doc.get("created_at")) if doc.get("created_at") else None
                    }
                    for doc in raw_docs
                ]

                logger.info(
                    "Fetched %d documents for household %s (search=%s, appliance_id=%s)",
                    len(sanitized_docs),
                    household_id,
                    search,
                    appliance_id
                )
                return sanitized_docs

            logger.warning(
                "Internal documents API returned HTTP %d for household %s",
                response.status_code,
                household_id
            )
            return []

    except httpx.RequestError as exc:
        logger.error("Failed to fetch household documents from %s: %s", url, str(exc))
        return []


@tool("get_appliance_warranty_details", args_schema=ApplianceWarrantyInput)
async def get_appliance_warranty_details(
    household_id: str,
    appliance_id: int
) -> dict[str, Any] | None:
    """
    Fetch warranty coverage records, expiry dates, provider details, and service history
    for a specific registered household appliance.
    """
    return await fetch_appliance_details(household_id=household_id, appliance_id=appliance_id)


@tool("get_household_documents", args_schema=HouseholdDocumentsInput)
async def get_household_documents(
    household_id: str,
    search: str | None = None,
    category: str | None = None,
    appliance_id: int | None = None
) -> list[dict[str, Any]]:
    """
    Fetch uploaded documents (invoices, warranty cards, user manuals, repair receipts)
    for a household from the HomeOps backend.
    """
    return await fetch_household_documents(
        household_id=household_id,
        search=search,
        category=category,
        appliance_id=appliance_id
    )
