import asyncio
import json
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any
import httpx
import redis.asyncio as redis

from app.core.config import settings

logger = logging.getLogger("homeops.monitoring")

METRICS_HASH_KEY = "homeops:ai:metrics:counters"
LATENCIES_LIST_KEY = "homeops:ai:metrics:latencies"
AUDIT_EVENTS_KEY = "homeops:ai:metrics:audit_events"
MAX_LATENCY_SAMPLES = 50
MAX_AUDIT_EVENTS = 25


def configure_langsmith() -> bool:
    """
    Configures LangSmith tracing environment variables when enabled in settings.
    Returns True if LangSmith tracing is active.
    """
    if settings.LANGCHAIN_TRACING_V2 and settings.LANGCHAIN_API_KEY:
        os.environ["LANGCHAIN_TRACING_V2"] = "true"
        os.environ["LANGCHAIN_API_KEY"] = settings.LANGCHAIN_API_KEY
        os.environ["LANGCHAIN_PROJECT"] = settings.LANGCHAIN_PROJECT
        logger.info("LangSmith tracing enabled for project '%s'", settings.LANGCHAIN_PROJECT)
        return True

    os.environ.setdefault("LANGCHAIN_TRACING_V2", "false")
    return False


class AIMonitoringService:
    """
    Operational observability and telemetry service for HomeOps AI.

    Tracks:
    - Request counts, success/guardrail/rate-limit/error outcomes
    - Specialist agent routing distribution
    - Rolling average and P95 latency (ms)
    - Sanitized audit event stream (never stores raw user prompts or PII)
    - Live dependency health (Redis, Node.js Backend, Groq config, LangSmith)
    """

    def __init__(self) -> None:
        self.client: redis.Redis | None = None
        self.started_at = datetime.now(timezone.utc)
        # In-memory fallback mirror if Redis is unavailable
        self._mem_counters: dict[str, int] = {}
        self._mem_latencies: list[float] = []
        self._mem_events: list[dict[str, Any]] = []

    def get_client(self) -> redis.Redis:
        if self.client is None:
            self.client = redis.Redis(
                host=settings.REDIS_HOST,
                port=settings.REDIS_PORT,
                db=settings.REDIS_DB,
                password=settings.REDIS_PASSWORD,
                decode_responses=True,
                socket_timeout=2.0,
                socket_connect_timeout=2.0,
            )
        return self.client

    async def record_event(
        self,
        *,
        request_id: str,
        household_id: str,
        user_id: str,
        user_role: str,
        outcome: str,
        latency_ms: float,
        specialist: str | None = None,
        guardrail_category: str | None = None,
        appliance_name: str | None = None,
        memory_turns_used: int = 0,
    ) -> None:
        """Records request metrics and a sanitized audit log entry."""
        rounded_latency = round(latency_ms, 2)
        audit_entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "request_id": request_id,
            "household_id": household_id,
            "user_role": user_role,
            "outcome": outcome,
            "specialist": specialist or "none",
            "guardrail_category": guardrail_category,
            "appliance": appliance_name,
            "memory_turns_used": memory_turns_used,
            "latency_ms": rounded_latency,
        }

        # Always mirror in-memory
        self._mem_counters["total_requests"] = self._mem_counters.get("total_requests", 0) + 1
        self._mem_counters[f"outcome:{outcome}"] = self._mem_counters.get(f"outcome:{outcome}", 0) + 1
        if specialist:
            self._mem_counters[f"specialist:{specialist}"] = (
                self._mem_counters.get(f"specialist:{specialist}", 0) + 1
            )
        if guardrail_category:
            self._mem_counters[f"guardrail:{guardrail_category}"] = (
                self._mem_counters.get(f"guardrail:{guardrail_category}", 0) + 1
            )
        self._mem_latencies.append(rounded_latency)
        self._mem_latencies = self._mem_latencies[-MAX_LATENCY_SAMPLES:]
        self._mem_events.insert(0, audit_entry)
        self._mem_events = self._mem_events[:MAX_AUDIT_EVENTS]

        try:
            r = self.get_client()
            async with r.pipeline(transaction=True) as pipe:
                pipe.hincrby(METRICS_HASH_KEY, "total_requests", 1)
                pipe.hincrby(METRICS_HASH_KEY, f"outcome:{outcome}", 1)
                if specialist:
                    pipe.hincrby(METRICS_HASH_KEY, f"specialist:{specialist}", 1)
                if guardrail_category:
                    pipe.hincrby(METRICS_HASH_KEY, f"guardrail:{guardrail_category}", 1)
                pipe.lpush(LATENCIES_LIST_KEY, str(rounded_latency))
                pipe.ltrim(LATENCIES_LIST_KEY, 0, MAX_LATENCY_SAMPLES - 1)
                pipe.lpush(AUDIT_EVENTS_KEY, json.dumps(audit_entry))
                pipe.ltrim(AUDIT_EVENTS_KEY, 0, MAX_AUDIT_EVENTS - 1)
                await asyncio.wait_for(pipe.execute(), timeout=1.5)
        except Exception as exc:
            logger.warning("Monitoring Redis write failed (using in-memory mirror): %s", str(exc))

    async def _probe_redis(self) -> dict[str, Any]:
        start = time.perf_counter()
        try:
            await asyncio.wait_for(self.get_client().ping(), timeout=1.5)
            return {
                "connected": True,
                "latency_ms": round((time.perf_counter() - start) * 1000, 2),
                "port": settings.REDIS_PORT,
            }
        except Exception as exc:
            return {"connected": False, "error": str(exc) or type(exc).__name__, "port": settings.REDIS_PORT}

    async def _probe_node_backend(self) -> dict[str, Any]:
        node_start = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=1.5) as client:
                resp = await client.get(f"{settings.NODE_BACKEND_URL.rstrip('/')}/api/health")
                return {
                    "connected": resp.status_code == 200,
                    "status_code": resp.status_code,
                    "latency_ms": round((time.perf_counter() - node_start) * 1000, 2),
                }
        except Exception as exc:
            return {"connected": False, "error": str(exc) or type(exc).__name__, "url": settings.NODE_BACKEND_URL}

    async def check_dependencies(self) -> dict[str, Any]:
        """Performs active health probes on Redis, Node.js backend, Qdrant, LLM, and LangSmith in parallel."""
        from app.services.rag import document_rag

        redis_status, node_status, qdrant_status = await asyncio.gather(
            self._probe_redis(),
            self._probe_node_backend(),
            document_rag.health_check(),
        )

        langsmith_enabled = bool(settings.LANGCHAIN_TRACING_V2 and settings.LANGCHAIN_API_KEY)
        llm_configured = bool(settings.LLM_API_KEY and settings.LLM_API_KEY != "dummy_key_for_testing")

        return {
            "redis": redis_status,
            "node_backend": node_status,
            "qdrant": qdrant_status,
            "llm": {
                "provider": settings.LLM_PROVIDER,
                "model": settings.LLM_MODEL,
                "configured": llm_configured,
                "temperature": settings.LLM_TEMPERATURE,
            },
            "langsmith": {
                "enabled": langsmith_enabled,
                "project": settings.LANGCHAIN_PROJECT if langsmith_enabled else None,
            },
        }

    async def get_snapshot(self, household_id: str | None = None) -> dict[str, Any]:
        """Returns aggregated counters, latency percentiles, recent events, and dependency health."""
        counters: dict[str, int] = {}
        latencies: list[float] = []
        events: list[dict[str, Any]] = []
        source = "redis"

        try:
            r = self.get_client()
            raw_counters, raw_latencies, raw_events = await asyncio.wait_for(
                asyncio.gather(
                    r.hgetall(METRICS_HASH_KEY),
                    r.lrange(LATENCIES_LIST_KEY, 0, MAX_LATENCY_SAMPLES - 1),
                    r.lrange(AUDIT_EVENTS_KEY, 0, MAX_AUDIT_EVENTS - 1),
                ),
                timeout=1.5,
            )
            counters = {k: int(v) for k, v in raw_counters.items()}
            latencies = [float(x) for x in raw_latencies]
            events = [json.loads(x) for x in raw_events]
        except Exception:
            source = "memory_fallback"
            counters = dict(self._mem_counters)
            latencies = list(self._mem_latencies)
            events = list(self._mem_events)

        if not counters and self._mem_counters:
            counters = dict(self._mem_counters)
            latencies = list(self._mem_latencies)
            events = list(self._mem_events)

        if household_id is not None:
            filtered_events = [
                e for e in events if str(e.get("household_id")) == str(household_id)
            ]
        else:
            filtered_events = events

        avg_latency = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
        sorted_latencies = sorted(latencies)
        p95_index = max(0, int(0.95 * (len(sorted_latencies) - 1))) if sorted_latencies else 0
        p95_latency = sorted_latencies[p95_index] if sorted_latencies else 0.0

        total = counters.get("total_requests", 0)
        success = counters.get("outcome:SUCCESS", 0)
        guardrail_blocked = counters.get("outcome:REJECTED_GUARDRAIL", 0)
        rate_limited = counters.get("outcome:RATE_LIMITED", 0)
        errors = counters.get("outcome:ERROR", 0)

        specialists = {
            "appliance_specialist": counters.get("specialist:appliance_specialist", 0),
            "repair_diagnosis": counters.get("specialist:repair_diagnosis", 0),
            "document_warranty": counters.get("specialist:document_warranty", 0),
            "operations_finance": counters.get("specialist:operations_finance", 0),
            "general_chat": counters.get("specialist:general_chat", 0),
        }

        dependencies = await self.check_dependencies()
        uptime_seconds = round((datetime.now(timezone.utc) - self.started_at).total_seconds(), 1)

        return {
            "service": "homeops-ai-service",
            "uptime_seconds": uptime_seconds,
            "telemetry_source": source,
            "summary": {
                "total_requests": total,
                "success_count": success,
                "success_rate_pct": round((success / total) * 100, 1) if total > 0 else 100.0,
                "guardrail_blocked_count": guardrail_blocked,
                "rate_limited_count": rate_limited,
                "error_count": errors,
                "avg_latency_ms": avg_latency,
                "p95_latency_ms": round(p95_latency, 2),
                "last_latency_ms": latencies[0] if latencies else 0.0,
            },
            "specialists": specialists,
            "dependencies": dependencies,
            "recent_events": filtered_events[:15],
        }

    async def close(self) -> None:
        if self.client:
            await self.client.aclose()


ai_monitoring = AIMonitoringService()
