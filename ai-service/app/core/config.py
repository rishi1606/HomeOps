import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

# Base directory for ai-service
BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    # Service Network
    AI_SERVICE_PORT: int = 8000
    ENVIRONMENT: str = "development"
    NODE_BACKEND_URL: str = "http://localhost:5000"

    # Service-to-Service Authentication
    AI_SERVICE_SECRET: str = "homeops_ai_secret_super_secure_key_2026_service"

    # Redis Configuration (supports local host/port or cloud REDIS_URL e.g. Upstash rediss://)
    REDIS_URL: str | None = None
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6380
    REDIS_DB: int = 0
    REDIS_PASSWORD: str | None = None
    REDIS_SSL: bool = False

    # Rate Limiting
    RATE_LIMIT_USER_PER_MINUTE: int = 20
    RATE_LIMIT_HOUSEHOLD_PER_MINUTE: int = 60
    RATE_LIMIT_FAIL_CLOSED: bool = True  # If Redis is down, fail closed (reject) or open

    # Conversation Memory (Redis)
    CONVERSATION_MEMORY_TTL_SECONDS: int = 86400  # 24 hours
    CONVERSATION_MEMORY_MAX_MESSAGES: int = 10    # Last 10 messages (5 turns)

    # Request Guardrail Limits
    MAX_MESSAGE_LENGTH: int = 2000
    MAX_REQUEST_BYTES: int = 32768  # 32 KB limit to prevent payload bombing

    # ========================================================
    # LLM Provider Configuration (Configured for Groq)
    # ========================================================
    LLM_PROVIDER: str = "groq"
    LLM_BASE_URL: str = "https://api.groq.com/openai/v1"
    LLM_MODEL: str = "openai/gpt-oss-120b"
    LLM_API_KEY: str = ""
    LLM_TEMPERATURE: float = 0.1  # Low temperature for factual appliance answers
    LLM_TIMEOUT_SECONDS: float = 30.0  # Cutoff after 30s to prevent hanging requests
    LLM_MAX_RETRIES: int = 2  # Max retries for transient provider hiccups
    LLM_MAX_TOKENS: int = 1024  # Max tokens in LLM response

    # ========================================================
    # Observability & Tracing (LangSmith)
    # ========================================================
    LANGCHAIN_TRACING_V2: bool = False
    LANGCHAIN_API_KEY: str | None = None
    LANGCHAIN_PROJECT: str = "HomeOps-MultiAgent"

    # ========================================================
    # Qdrant Vector Store & PDF RAG Configuration
    # ========================================================
    QDRANT_URL: str = "http://localhost:6333"
    QDRANT_API_KEY: str | None = None
    QDRANT_PATH: str | None = None  # Optional embedded disk path (e.g. /app/qdrant_storage)
    QDRANT_COLLECTION: str = "homeops_documents"
    RAG_CHUNK_SIZE: int = 700
    RAG_CHUNK_OVERLAP: int = 120
    RAG_TOP_K: int = 5

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()