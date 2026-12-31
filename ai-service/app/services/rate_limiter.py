import logging
from typing import Any
import redis.asyncio as redis
from fastapi import HTTPException, status
from app.core.config import settings

logger = logging.getLogger("homeops.rate_limiter")


class RateLimiter:
    """
    Production Redis-based Rate Limiter.
    
    HomeOps Scenario:
    - Enforces 20 requests/minute for Darsh (usr_darsh_9921)
    - Enforces 60 requests/minute for Nayana Niwas 304 (hh_nayana_304)
    - Fails closed if Redis is down and RATE_LIMIT_FAIL_CLOSED is True.
    """

    def __init__(self):
        # We initialize the async Redis client using settings from config.py
        # Redis runs on port 6380 in HomeOps docker-compose
        self.client: redis.Redis | None = None

    def get_client(self) -> redis.Redis:
        """Lazy initialization of the Redis connection pool."""
        if self.client is None:
            self.client = redis.Redis(
                host=settings.REDIS_HOST,
                port=settings.REDIS_PORT,
                db=settings.REDIS_DB,
                password=settings.REDIS_PASSWORD,
                decode_responses=True,
                socket_timeout=2.0,  # 2 second timeout so slow Redis doesn't hang requests
                socket_connect_timeout=2.0
            )
        return self.client

    async def check_rate_limit(self, user_id: str, household_id: str) -> None:
        """
        Atomically increments and checks both User and Household rate limits.
        Raises HTTP 429 if limit is exceeded.
        Raises HTTP 503 if Redis fails and FAIL_CLOSED is enabled.
        """
        r = self.get_client()

        # Keys grouped by 60-second window
        user_key = f"homeops:ratelimit:user:{user_id}"
        household_key = f"homeops:ratelimit:household:{household_id}"

        try:
            # Atomic pipeline: Sends both INCR commands to Redis in 1 network trip
            async with r.pipeline(transaction=True) as pipe:
                pipe.incr(user_key)
                pipe.expire(user_key, 60)
                pipe.incr(household_key)
                pipe.expire(household_key, 60)
                results = await pipe.execute()

            user_count = results[0]
            household_count = results[2]

            # Check 1: User limit (e.g. Darsh max 20/min)
            if user_count > settings.RATE_LIMIT_USER_PER_MINUTE:
                logger.warning(
                    f"Rate limit exceeded for user={user_id} (count={user_count}/{settings.RATE_LIMIT_USER_PER_MINUTE})"
                )
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "error": "RATE_LIMIT_EXCEEDED",
                        "message": "User rate limit exceeded. Please wait before asking more questions.",
                        "retry_after_seconds": 60
                    },
                    headers={"Retry-After": "60"}
                )

            # Check 2: Household limit (e.g. Nayana Niwas 304 max 60/min)
            if household_count > settings.RATE_LIMIT_HOUSEHOLD_PER_MINUTE:
                logger.warning(
                    f"Rate limit exceeded for household={household_id} (count={household_count}/{settings.RATE_LIMIT_HOUSEHOLD_PER_MINUTE})"
                )
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "error": "RATE_LIMIT_EXCEEDED",
                        "message": "Household rate limit exceeded. Please wait a moment before sending more requests.",
                        "retry_after_seconds": 60
                    },
                    headers={"Retry-After": "60"}
                )

        except redis.RedisError as e:
            logger.error(f"Redis rate limiter connection error: {str(e)}")
            
            # Fail-Closed policy: If Redis is down and fail-closed is active, reject request safely
            if settings.RATE_LIMIT_FAIL_CLOSED:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail={
                        "error": "RATE_LIMITER_UNAVAILABLE",
                        "message": "Security rate-limiter is temporarily unavailable. Request blocked for safety."
                    }
                )
            else:
                # Fail-Open policy: Allow request if explicitly configured for development
                logger.warning("Redis down but RATE_LIMIT_FAIL_CLOSED=false: allowing request through.")

    async def close(self):
        """Clean shutdown of Redis connection pool."""
        if self.client:
            await self.client.aclose()


# Global singleton instance
rate_limiter = RateLimiter()