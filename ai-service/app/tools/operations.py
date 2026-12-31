import asyncio
import logging
from typing import Any
import httpx
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from app.core.config import Settings
from app.tools.appliances import _clean_date

logger = logging.getLogger("homeops.tools.operations")
settings = Settings()


class HouseholdScopeInput(BaseModel):
    """Input schema for household operations & finance tools."""
    household_id: str = Field(
        description="The household ID (e.g. '3') whose records to retrieve."
    )


async def _internal_get(path: str, params: dict[str, Any] | None = None) -> dict[str, Any] | None:
    url = f"{settings.NODE_BACKEND_URL.rstrip('/')}{path}"
    headers = {
        "X-Service-Key": settings.AI_SERVICE_SECRET,
        "Accept": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, headers=headers, params=params or {})
            if resp.status_code == 200:
                return resp.json()
            logger.warning("Internal GET %s returned HTTP %d", path, resp.status_code)
    except httpx.RequestError as exc:
        logger.error("Internal GET %s failed: %s", path, str(exc))
    return None


async def fetch_finance_snapshot(household_id: str) -> dict[str, Any]:
    """Fetches live financial summary, bills, recent expenses, and active subscriptions."""
    base = f"/api/internal/households/{household_id}"
    summary_res, bills_res, exp_res, subs_res = await asyncio.gather(
        _internal_get(f"{base}/finance/summary"),
        _internal_get(f"{base}/bills", {"limit": 15}),
        _internal_get(f"{base}/expenses", {"limit": 15}),
        _internal_get(f"{base}/subscriptions", {"limit": 15}),
    )

    raw_summary = (summary_res or {}).get("data") or {}
    bills = [
        {
            "id": b.get("id"),
            "title": b.get("title"),
            "category": b.get("category_name"),
            "provider": b.get("provider_name"),
            "amount": b.get("amount"),
            "currency": b.get("currency", "INR"),
            "due_date": _clean_date(b.get("due_date")),
            "status": b.get("status"),
        }
        for b in ((bills_res or {}).get("data") or [])
    ]
    expenses = [
        {
            "id": e.get("id"),
            "title": e.get("title"),
            "category": e.get("category_name"),
            "amount": e.get("amount"),
            "currency": e.get("currency", "INR"),
            "expense_date": _clean_date(e.get("expense_date")),
            "vendor": e.get("vendor_name"),
            "payment_method": e.get("payment_method"),
        }
        for e in ((exp_res or {}).get("data") or [])
    ]
    subscriptions = [
        {
            "id": s.get("id"),
            "name": s.get("name"),
            "provider": s.get("provider"),
            "amount": s.get("amount"),
            "currency": s.get("currency", "INR"),
            "billing_cycle": s.get("billing_cycle"),
            "next_billing_date": _clean_date(s.get("next_billing_date")),
            "status": s.get("status"),
        }
        for s in ((subs_res or {}).get("data") or [])
    ]

    return {
        "summary": raw_summary,
        "bills": bills,
        "expenses": expenses,
        "subscriptions": subscriptions,
    }


async def fetch_maintenance_snapshot(household_id: str) -> dict[str, Any]:
    """Fetches maintenance summary, repair requests, schedules, and saved service providers."""
    base = f"/api/internal/households/{household_id}"
    summary_res, repairs_res, sched_res, prov_res = await asyncio.gather(
        _internal_get(f"{base}/maintenance/summary"),
        _internal_get(f"{base}/repair-requests", {"limit": 15}),
        _internal_get(f"{base}/maintenance-schedules", {"limit": 15}),
        _internal_get(f"{base}/service-providers", {"limit": 15}),
    )

    raw_summary = (summary_res or {}).get("data") or {}
    repairs = [
        {
            "id": r.get("id"),
            "title": r.get("title"),
            "appliance_name": r.get("appliance_name"),
            "service_provider_name": r.get("service_provider_name"),
            "priority": r.get("priority"),
            "status": r.get("status"),
            "reported_date": _clean_date(r.get("reported_date")),
            "scheduled_date": _clean_date(r.get("scheduled_date")),
            "estimated_cost": r.get("estimated_cost"),
        }
        for r in ((repairs_res or {}).get("data") or [])
    ]
    schedules = [
        {
            "id": sc.get("id"),
            "title": sc.get("title"),
            "appliance_name": sc.get("appliance_name"),
            "frequency": sc.get("frequency"),
            "next_due_date": _clean_date(sc.get("next_due_date")),
            "is_active": sc.get("is_active"),
        }
        for sc in ((sched_res or {}).get("data") or [])
    ]
    providers = [
        {
            "id": p.get("id"),
            "name": p.get("name"),
            "business_name": p.get("business_name"),
            "phone": p.get("phone"),
            "service_type": p.get("service_type"),
        }
        for p in ((prov_res or {}).get("data") or [])
    ]

    return {
        "upcoming_maintenance_tasks": raw_summary.get("upcoming_tasks", []),
        "overdue_maintenance_tasks": raw_summary.get("overdue_tasks", []),
        "repairs": repairs,
        "schedules": schedules,
        "service_providers": providers,
    }


async def fetch_tasks_snapshot(household_id: str) -> dict[str, Any]:
    """Fetches household tasks summary, tasks, and pending reminders."""
    base = f"/api/internal/households/{household_id}"
    summary_res, tasks_res, rem_res = await asyncio.gather(
        _internal_get(f"{base}/tasks/summary"),
        _internal_get(f"{base}/tasks", {"limit": 15}),
        _internal_get(f"{base}/reminders", {"limit": 15}),
    )

    raw_summary = (summary_res or {}).get("data") or {}
    tasks = [
        {
            "id": t.get("id"),
            "title": t.get("title"),
            "status": t.get("status"),
            "priority": t.get("priority"),
            "due_date": _clean_date(t.get("due_date")),
        }
        for t in ((tasks_res or {}).get("data") or [])
    ]
    reminders = [
        {
            "id": rem.get("id"),
            "title": rem.get("title"),
            "reminder_date": _clean_date(rem.get("reminder_date")),
            "reminder_time": rem.get("reminder_time"),
            "status": rem.get("status"),
        }
        for rem in ((rem_res or {}).get("data") or [])
    ]

    return {
        "metrics": raw_summary.get("metrics", {}),
        "tasks": tasks,
        "reminders": reminders,
    }


@tool("get_household_finances", args_schema=HouseholdScopeInput)
async def get_household_finances(household_id: str) -> dict[str, Any]:
    """Fetch live household bills, expenses, active subscriptions, and monthly financial totals."""
    return await fetch_finance_snapshot(household_id)


@tool("get_household_maintenance", args_schema=HouseholdScopeInput)
async def get_household_maintenance(household_id: str) -> dict[str, Any]:
    """Fetch household repair requests, maintenance schedules/tasks, and saved service providers."""
    return await fetch_maintenance_snapshot(household_id)


@tool("get_household_tasks", args_schema=HouseholdScopeInput)
async def get_household_tasks(household_id: str) -> dict[str, Any]:
    """Fetch household tasks, assignments summary, and pending reminders."""
    return await fetch_tasks_snapshot(household_id)
