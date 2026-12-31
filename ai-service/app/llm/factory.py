import logging
from langchain_core.language_models.chat_models import BaseChatModel
from app.core.config import settings

logger = logging.getLogger("homeops.llm.factory")


def get_chat_model(
    temperature: float | None = None,
    max_tokens: int | None = None,
    timeout: float | None = None
) -> BaseChatModel:
    """
    Factory function that creates a configured LangChain Chat Model.
    
    HomeOps Scenario:
    - Provides a fast, reliable model connection for Darsh and Rishi's questions
      about the Samsung Refrigerator or Kent Water Purifier.
    - Connects to Groq using openai/gpt-oss-120b via OpenAI-compatible endpoint.
    - Enforces strict timeout (30s) and automatic retries (2 attempts).
    """
    provider = settings.LLM_PROVIDER.lower().strip()
    api_key = settings.LLM_API_KEY
    model_name = settings.LLM_MODEL
    base_url = settings.LLM_BASE_URL

    # Validation: Ensure an API key is configured before attempting network calls
    if not api_key or api_key == "dummy_key_for_testing":
        logger.warning(
            "LLM_API_KEY is not configured or using dummy key. Real LLM calls will fail until a valid key is set."
        )

    # Effective parameters (allow caller override or fallback to config.py settings)
    effective_temp = temperature if temperature is not None else settings.LLM_TEMPERATURE
    effective_max_tokens = max_tokens if max_tokens is not None else settings.LLM_MAX_TOKENS
    effective_timeout = timeout if timeout is not None else settings.LLM_TIMEOUT_SECONDS

    # -------------------------------------------------------------
    # 1. Groq & OpenAI-compatible providers
    # -------------------------------------------------------------
    if provider == "groq":
        try:
            from langchain_openai import ChatOpenAI
            return ChatOpenAI(
                model=model_name,
                api_key=api_key,
                base_url=base_url or "https://api.groq.com/openai/v1",
                temperature=effective_temp,
                max_tokens=effective_max_tokens,
                timeout=effective_timeout,
                max_retries=settings.LLM_MAX_RETRIES
            )
        except ImportError:
            from langchain_groq import ChatGroq
            return ChatGroq(
                model=model_name,
                groq_api_key=api_key,
                temperature=effective_temp,
                max_tokens=effective_max_tokens,
                timeout=effective_timeout,
                max_retries=settings.LLM_MAX_RETRIES
            )
    elif provider == "openai":
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(
            model=model_name,
            api_key=api_key,
            base_url=base_url if base_url else None,
            temperature=effective_temp,
            max_tokens=effective_max_tokens,
            timeout=effective_timeout,
            max_retries=settings.LLM_MAX_RETRIES
        )

    # -------------------------------------------------------------
    # 2. Google Gemini provider (fallback / alternative)
    # -------------------------------------------------------------
    elif provider in ["google", "gemini", "google-genai"]:
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(
            model=model_name or "gemini-1.5-flash",
            google_api_key=api_key,
            temperature=effective_temp,
            max_output_tokens=effective_max_tokens,
            timeout=effective_timeout,
            max_retries=settings.LLM_MAX_RETRIES
        )

    else:
        raise ValueError(
            f"Unsupported LLM provider '{provider}'. Supported providers are: 'groq', 'openai', 'google'."
        )