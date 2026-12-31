from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.api.v1.chat import router as chat_router
from app.api.v1.monitoring import router as monitoring_router
from app.services.rate_limiter import rate_limiter
from app.services.memory import conversation_memory
from app.services.monitoring import ai_monitoring, configure_langsmith
from app.services.rag import document_rag


# Lifespan manager: Configure LangSmith tracing and cleanly close Redis & Qdrant pools
@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_langsmith()
    yield
    await rate_limiter.close()
    await conversation_memory.close()
    await ai_monitoring.close()
    await document_rag.close()


app = FastAPI(
    title="HomeOps AI Service",
    description="Production AI Gateway, Security Guardrails, Multi-Agent LangGraph & Observability for HomeOps",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount AI Gateway & Monitoring routers under /api/v1
app.include_router(chat_router, prefix="/api/v1")
app.include_router(monitoring_router, prefix="/api/v1")


@app.get("/")
def read_root():
    """Root endpoint to verify AI service is running."""
    return {
        "service": "homeops-ai-service",
        "status": "running",
        "version": "1.0.0",
        "environment": settings.ENVIRONMENT
    }


@app.get("/health")
async def health_check():
    """Deep health check verifying Redis, Node.js Backend, LLM config, and LangSmith status."""
    dependencies = await ai_monitoring.check_dependencies()
    overall_ok = dependencies["redis"].get("connected", False) and dependencies["llm"].get("configured", False)
    return {
        "status": "ok" if overall_ok else "degraded",
        "service": "homeops-ai-service",
        "version": "1.0.0",
        "backend_url": settings.NODE_BACKEND_URL,
        "dependencies": dependencies,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=settings.AI_SERVICE_PORT, reload=True)
