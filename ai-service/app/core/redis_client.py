import redis.asyncio as redis
from app.core.config import settings


def create_redis_client() -> redis.Redis:
    """
    Creates an async Redis client supporting local Redis and TLS-enabled
    cloud providers (e.g. Upstash rediss:// URLs or REDIS_SSL=true).
    """
    redis_url = (settings.REDIS_URL or "").strip()
    if redis_url:
        return redis.from_url(
            redis_url,
            decode_responses=True,
            socket_timeout=5.0,
            socket_connect_timeout=5.0,
        )

    return redis.Redis(
        host=settings.REDIS_HOST,
        port=settings.REDIS_PORT,
        db=settings.REDIS_DB,
        password=settings.REDIS_PASSWORD,
        ssl=settings.REDIS_SSL,
        decode_responses=True,
        socket_timeout=5.0,
        socket_connect_timeout=5.0,
    )
