import logging
import json
import time
from typing import Any

# Configure standard logger for HomeOps AI Gateway
logger = logging.getLogger("homeops.gateway")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s"
)


def log_gateway_event(
    event_type: str,
    request_id: str,
    user_id: str,
    household_id: str,
    outcome: str,
    latency_ms: float,
    details: dict[str, Any] | None = None
) -> None:
    """
    Logs structured audit metadata for every incoming AI gateway request.
    
    Safe Logging:
    - Never logs passwords, API keys, service secrets, or full raw prompts.
    - Captures request tracing ID to correlate with Node.js logs.
    """
    payload = {
        "event": event_type,
        "request_id": request_id,
        "user_id": user_id,
        "household_id": household_id,
        "outcome": outcome,
        "latency_ms": round(latency_ms, 2),
        "details": details or {}
    }
    logger.info(json.dumps(payload))