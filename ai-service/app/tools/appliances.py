import logging
from typing import Any
import httpx
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from app.core.config import Settings

logger = logging.getLogger("homeops.tools.appliances")
settings = Settings()


def _clean_date(value: Any) -> str | None:
    if not value:
        return None
    text = str(value).strip()
    return text[:10] if len(text) >= 10 and text[4:5] == "-" and text[7:8] == "-" else text


class ApplianceQueryInput(BaseModel):
    """Input schema for querying registered household appliances."""
    household_id: str = Field(
        description="The unique household ID (e.g. 'hh_nayana_304' or '1') whose appliances to retrieve."
    )
    search: str | None = Field(
        default=None,
        description="Optional filter term to match appliance name, brand, model, or serial number (e.g. 'Samsung', 'Kent')."
    )


async def fetch_household_appliances(
    household_id: str,
    search: str | None = None,
    limit: int = 50
) -> list[dict[str, Any]]:
    """
    Direct asynchronous HTTP client function that calls the internal Node.js backend.
    
    Security & Architecture Rules:
    - Bypasses public internet; communicates strictly over internal microservice network.
    - Sends trusted service header 'X-Service-Key' for authentication.
    - Python never executes direct SQL on MySQL; it queries Node's trusted RBAC layer.
    """
    url = f"{settings.NODE_BACKEND_URL.rstrip('/')}/api/internal/households/{household_id}/appliances"
    headers = {
        "X-Service-Key": settings.AI_SERVICE_SECRET,
        "Accept": "application/json"
    }
    params: dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["search"] = search.strip()

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=headers, params=params)

            if response.status_code == 200:
                data = response.json()
                raw_appliances = data.get("data", [])

                # Shape and sanitize records to conserve LLM context tokens
                sanitized_appliances = []
                for item in raw_appliances:
                    sanitized_appliances.append({
                        "id": item.get("id"),
                        "name": item.get("name"),
                        "brand": item.get("brand"),
                        "model_number": item.get("model_number"),
                        "serial_number": item.get("serial_number"),
                        "category_name": item.get("category_name"),
                        "location": item.get("location"),
                        "status": item.get("status"),
                        "warranty_status": item.get("warranty_status"),
                        "purchase_date": _clean_date(item.get("purchase_date")),
                        "purchase_price": item.get("purchase_price"),
                        "currency": item.get("currency", "INR"),
                        "description": item.get("description")
                    })

                logger.info(
                    "Fetched %d appliances for household %s (search: %s)",
                    len(sanitized_appliances),
                    household_id,
                    search
                )
                return sanitized_appliances

            logger.warning(
                "Internal appliance API returned HTTP %d for household %s: %s",
                response.status_code,
                household_id,
                response.text
            )
            return []

    except httpx.RequestError as exc:
        logger.error(
            "Failed to connect to internal Node.js backend at %s: %s",
            url,
            str(exc)
        )
        return []


@tool("get_household_appliances", args_schema=ApplianceQueryInput)
async def get_household_appliances(
    household_id: str,
    search: str | None = None
) -> list[dict[str, Any]]:
    """
    Fetch the list of registered appliances for a given household ID from the HomeOps backend.
    Returns real database records including brand, model number, serial number, location, and warranty status.
    """
    return await fetch_household_appliances(household_id=household_id, search=search)
