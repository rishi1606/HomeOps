from typing import Any
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from app.core.security import verify_service_key
from app.services.monitoring import ai_monitoring
from app.services.memory import conversation_memory
from app.services.rag import document_rag

router = APIRouter(prefix="/ai", tags=["AI Monitoring & Memory"])


class DocumentIndexRequest(BaseModel):
    household_id: str
    document_id: int
    appliance_id: int | None = None
    title: str
    description: str | None = None
    category: str = "other"
    original_filename: str = "document.pdf"
    file_extension: str | None = None


@router.get(
    "/monitoring/metrics",
    summary="AI Gateway Operational Metrics & Dependency Health",
    description="Returns real-time AI telemetry, specialist routing distribution, latency percentiles, dependency health, and sanitized audit logs.",
)
async def get_ai_metrics(
    household_id: str | None = Query(default=None, description="Optional household ID to scope audit events"),
    authenticated: bool = Depends(verify_service_key),
) -> dict[str, Any]:
    return await ai_monitoring.get_snapshot(household_id=household_id)


@router.delete(
    "/conversations/{household_id}/{user_id}/{conversation_id}",
    summary="Clear Conversation Memory",
    description="Clears Redis-persisted multi-turn conversation history for a resident thread.",
)
async def clear_conversation_memory(
    household_id: str,
    user_id: str,
    conversation_id: str,
    authenticated: bool = Depends(verify_service_key),
) -> dict[str, Any]:
    cleared = await conversation_memory.clear_context(
        household_id=household_id,
        user_id=user_id,
        conversation_id=conversation_id,
    )
    return {
        "status": "cleared" if cleared else "degraded",
        "household_id": household_id,
        "conversation_id": conversation_id,
    }


@router.post(
    "/documents/index",
    summary="Index Document into Qdrant Vector Store",
    description="Extracts text from an uploaded PDF/document and indexes chunk vectors into Qdrant.",
)
async def index_household_document(
    payload: DocumentIndexRequest,
    authenticated: bool = Depends(verify_service_key),
) -> dict[str, Any]:
    chunks_indexed = await document_rag.index_document(
        household_id=payload.household_id,
        document_id=payload.document_id,
        appliance_id=payload.appliance_id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        original_filename=payload.original_filename,
        file_extension=payload.file_extension,
    )
    return {
        "status": "indexed",
        "household_id": payload.household_id,
        "document_id": payload.document_id,
        "chunks_indexed": chunks_indexed,
    }


@router.delete(
    "/documents/{household_id}/{document_id}",
    summary="Remove Document Vectors from Qdrant",
    description="Deletes all Qdrant vector chunks associated with a deleted household document.",
)
async def delete_household_document_vectors(
    household_id: str,
    document_id: int,
    authenticated: bool = Depends(verify_service_key),
) -> dict[str, Any]:
    await document_rag.delete_document(household_id=household_id, document_id=document_id)
    return {
        "status": "deleted",
        "household_id": household_id,
        "document_id": document_id,
    }
