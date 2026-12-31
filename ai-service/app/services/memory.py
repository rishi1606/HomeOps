import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Any
import redis.asyncio as redis
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage

from app.core.config import settings

logger = logging.getLogger("homeops.memory")


class ConversationMemoryService:
    """
    Redis-backed multi-turn conversation memory for HomeOps AI threads.

    Stores recent user/assistant turns and the active appliance context per
    (household_id, user_id, conversation_id) with automatic TTL expiration.
    """

    def __init__(self) -> None:
        self.client: redis.Redis | None = None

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

    @staticmethod
    def _build_key(household_id: str, user_id: str, conversation_id: str) -> str:
        return f"homeops:memory:{household_id}:{user_id}:{conversation_id}"

    async def load_context(
        self,
        household_id: str,
        user_id: str,
        conversation_id: str | None,
    ) -> dict[str, Any]:
        """
        Loads prior messages and last known appliance context for a thread.
        Fails softly to empty history if Redis is unreachable.
        """
        if not conversation_id:
            return {"messages": [], "last_appliance": None, "last_diagnosis": None}

        key = self._build_key(household_id, user_id, conversation_id)
        try:
            raw = await asyncio.wait_for(self.get_client().get(key), timeout=1.5)
            if not raw:
                return {"messages": [], "last_appliance": None, "last_diagnosis": None}

            payload = json.loads(raw)
            history_msgs: list[BaseMessage] = []
            for item in payload.get("turns", []):
                role = item.get("role")
                content = item.get("content", "")
                if role == "user" and content:
                    history_msgs.append(HumanMessage(content=content))
                elif role == "assistant" and content:
                    history_msgs.append(AIMessage(content=content))

            return {
                "messages": history_msgs,
                "last_appliance": payload.get("last_appliance"),
                "last_diagnosis": payload.get("last_diagnosis"),
            }
        except (redis.RedisError, json.JSONDecodeError, TimeoutError, asyncio.TimeoutError, OSError) as exc:
            logger.warning("Could not load conversation memory for %s: %s", key, str(exc))
            return {"messages": [], "last_appliance": None, "last_diagnosis": None}

    async def save_turn(
        self,
        household_id: str,
        user_id: str,
        conversation_id: str | None,
        user_message: str,
        assistant_message: str,
        appliance_name: str | None = None,
        diagnosis_summary: str | None = None,
        specialist: str | None = None,
    ) -> None:
        """
        Appends the completed user/assistant turn and updates active context.
        """
        if not conversation_id:
            return

        key = self._build_key(household_id, user_id, conversation_id)
        try:
            r = self.get_client()
            raw = await asyncio.wait_for(r.get(key), timeout=1.5)
            payload = json.loads(raw) if raw else {"turns": []}

            turns: list[dict[str, Any]] = payload.get("turns", [])
            now_iso = datetime.now(timezone.utc).isoformat()
            turns.append({"role": "user", "content": user_message, "timestamp": now_iso})
            turns.append({
                "role": "assistant",
                "content": assistant_message,
                "specialist": specialist,
                "timestamp": now_iso,
            })

            max_msgs = max(2, settings.CONVERSATION_MEMORY_MAX_MESSAGES)
            payload["turns"] = turns[-max_msgs:]
            if appliance_name:
                payload["last_appliance"] = appliance_name
            if diagnosis_summary:
                payload["last_diagnosis"] = diagnosis_summary
            payload["updated_at"] = now_iso

            await asyncio.wait_for(
                r.set(
                    key,
                    json.dumps(payload),
                    ex=settings.CONVERSATION_MEMORY_TTL_SECONDS,
                ),
                timeout=1.5,
            )
        except (redis.RedisError, json.JSONDecodeError, TimeoutError, asyncio.TimeoutError, OSError) as exc:
            logger.warning("Could not persist conversation memory for %s: %s", key, str(exc))

    async def clear_context(
        self,
        household_id: str,
        user_id: str,
        conversation_id: str,
    ) -> bool:
        """Deletes stored conversation turns for a thread."""
        key = self._build_key(household_id, user_id, conversation_id)
        try:
            await asyncio.wait_for(self.get_client().delete(key), timeout=1.5)
            return True
        except (redis.RedisError, TimeoutError, asyncio.TimeoutError, OSError) as exc:
            logger.warning("Could not clear conversation memory for %s: %s", key, str(exc))
            return False

    async def close(self) -> None:
        if self.client:
            await self.client.aclose()


conversation_memory = ConversationMemoryService()
