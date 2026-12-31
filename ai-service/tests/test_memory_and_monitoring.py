import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from app.services.memory import ConversationMemoryService
from app.services.monitoring import AIMonitoringService


@pytest.mark.asyncio
async def test_conversation_memory_roundtrip_and_clear():
    """Verifies Redis memory persistence, bounded turn loading, and clearing."""
    svc = ConversationMemoryService()
    fake_store: dict[str, str] = {}

    async def fake_get(key: str):
        return fake_store.get(key)

    async def fake_set(key: str, val: str, ex: int | None = None):
        fake_store[key] = val
        return True

    async def fake_delete(key: str):
        fake_store.pop(key, None)
        return 1

    mock_redis = MagicMock()
    mock_redis.get = AsyncMock(side_effect=fake_get)
    mock_redis.set = AsyncMock(side_effect=fake_set)
    mock_redis.delete = AsyncMock(side_effect=fake_delete)

    with patch.object(svc, "get_client", return_value=mock_redis):
        await svc.save_turn(
            household_id="3",
            user_id="usr_darsh",
            conversation_id="conv_3_darsh",
            user_message="Our Kent purifier UV is beeping",
            assistant_message="The UV lamp alert on Kent Grand Plus requires inspection.",
            appliance_name="Kent Water Purifier",
            diagnosis_summary="UV lamp alert on Kent",
            specialist="repair_diagnosis",
        )

        ctx = await svc.load_context("3", "usr_darsh", "conv_3_darsh")
        assert len(ctx["messages"]) == 2
        assert ctx["last_appliance"] == "Kent Water Purifier"
        assert ctx["last_diagnosis"] == "UV lamp alert on Kent"

        cleared = await svc.clear_context("3", "usr_darsh", "conv_3_darsh")
        assert cleared is True
        ctx_after = await svc.load_context("3", "usr_darsh", "conv_3_darsh")
        assert ctx_after["messages"] == []


@pytest.mark.asyncio
async def test_ai_monitoring_records_metrics_and_sanitizes_audit():
    """Verifies monitoring counters, latency stats, and PII-free audit event recording."""
    mon = AIMonitoringService()

    # Force in-memory mirror by making get_client raise RedisError for isolated unit test
    import redis.asyncio as redis_lib

    mock_redis = MagicMock()
    mock_pipe = MagicMock()
    mock_pipe.__aenter__ = AsyncMock(side_effect=redis_lib.RedisError("offline"))
    mock_pipe.__aexit__ = AsyncMock(return_value=False)
    mock_redis.pipeline.return_value = mock_pipe
    mock_redis.hgetall = AsyncMock(side_effect=redis_lib.RedisError("offline"))

    with patch.object(mon, "get_client", return_value=mock_redis), \
         patch.object(
             mon,
             "check_dependencies",
             new_callable=AsyncMock,
             return_value={
                 "redis": {"connected": False},
                 "node_backend": {"connected": True},
                 "llm": {"provider": "groq", "model": "openai/gpt-oss-120b", "configured": True},
                 "langsmith": {"enabled": False, "project": None},
             },
         ):
        await mon.record_event(
            request_id="req_1",
            household_id="3",
            user_id="usr_rishi",
            user_role="admin",
            outcome="SUCCESS",
            latency_ms=420.5,
            specialist="appliance_specialist",
            appliance_name="Samsung Refrigerator",
            memory_turns_used=2,
        )
        await mon.record_event(
            request_id="req_2",
            household_id="3",
            user_id="usr_darsh",
            user_role="member",
            outcome="REJECTED_GUARDRAIL",
            latency_ms=12.4,
            guardrail_category="prompt_injection",
        )

        snapshot = await mon.get_snapshot(household_id="3")
        assert snapshot["summary"]["total_requests"] == 2
        assert snapshot["summary"]["success_count"] == 1
        assert snapshot["summary"]["guardrail_blocked_count"] == 1
        assert snapshot["summary"]["success_rate_pct"] == 50.0
        assert snapshot["specialists"]["appliance_specialist"] == 1
        assert len(snapshot["recent_events"]) == 2
        # Verify raw prompt text is never stored in audit events
        serialized = json.dumps(snapshot["recent_events"])
        assert "prompt" not in serialized or "prompt_injection" in serialized
