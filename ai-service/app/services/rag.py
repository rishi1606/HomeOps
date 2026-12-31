import asyncio
import hashlib
import io
import logging
import re
import uuid
import zlib
from typing import Any

import httpx
import numpy as np
from pypdf import PdfReader
from qdrant_client import AsyncQdrantClient, models

from app.core.config import settings

logger = logging.getLogger("homeops.rag")

DENSE_DIM = 384
TOKEN_RE = re.compile(r"[a-z0-9]+(?:[-./][a-z0-9]+)*", re.IGNORECASE)


def _tokenize(text: str) -> list[str]:
    return [tok.lower() for tok in TOKEN_RE.findall(text or "")]


def _embed_dense(text: str) -> list[float]:
    """
    Deterministic 384-dim signed feature-hashed embedding over word unigrams,
    bigrams, and character 4-grams, L2-normalized for cosine similarity in Qdrant.
    """
    vec = np.zeros(DENSE_DIM, dtype=np.float32)
    tokens = _tokenize(text)
    if not tokens:
        return vec.tolist()

    features: list[tuple[str, float]] = []
    for i, tok in enumerate(tokens):
        features.append((f"w:{tok}", 1.5))
        if i + 1 < len(tokens):
            features.append((f"bg:{tok}_{tokens[i + 1]}", 1.2))
        if len(tok) >= 4:
            for start in range(len(tok) - 3):
                features.append((f"c4:{tok[start:start + 4]}", 0.5))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        h = int.from_bytes(digest, "little")
        idx = h % DENSE_DIM
        sign = 1.0 if ((h >> 17) & 1) == 0 else -1.0
        vec[idx] += sign * weight

    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec /= norm
    return vec.tolist()


def _embed_sparse(text: str) -> models.SparseVector:
    """
    Deterministic sparse TF vector for exact SKU, invoice number, phone, and keyword matching.
    """
    counts: dict[int, float] = {}
    for tok in _tokenize(text):
        idx = zlib.crc32(tok.encode("utf-8")) & 0x7FFFFFFF
        counts[idx] = counts.get(idx, 0.0) + 1.0

    if not counts:
        return models.SparseVector(indices=[], values=[])

    sorted_items = sorted(counts.items())
    return models.SparseVector(
        indices=[k for k, _ in sorted_items],
        values=[float(1.0 + np.log1p(v)) for _, v in sorted_items],
    )


def extract_pages_from_bytes(raw_bytes: bytes, file_extension: str | None) -> list[tuple[int, str]]:
    """Extracts clean page-indexed text from PDF or plain-text bytes."""
    ext = (file_extension or "").lower().lstrip(".")
    pages: list[tuple[int, str]] = []

    if ext == "pdf" or raw_bytes[:4] == b"%PDF":
        try:
            reader = PdfReader(io.BytesIO(raw_bytes))
            for page_idx, page in enumerate(reader.pages, start=1):
                extracted = (page.extract_text() or "").strip()
                if extracted:
                    cleaned = re.sub(r"[ \t]+", " ", extracted)
                    pages.append((page_idx, cleaned))
        except Exception as exc:
            logger.warning("Failed to parse PDF bytes: %s", str(exc))
    elif ext in {"txt", "md", "csv", "json"}:
        try:
            decoded = raw_bytes.decode("utf-8", errors="ignore").strip()
            if decoded:
                pages.append((1, decoded))
        except Exception as exc:
            logger.warning("Failed to decode text bytes: %s", str(exc))

    return pages


def chunk_document_pages(
    pages: list[tuple[int, str]],
    chunk_size: int | None = None,
    overlap: int | None = None,
) -> list[dict[str, Any]]:
    """Splits extracted pages into overlapping semantic chunks."""
    size = chunk_size or settings.RAG_CHUNK_SIZE
    ov = overlap or settings.RAG_CHUNK_OVERLAP
    chunks: list[dict[str, Any]] = []

    for page_num, text in pages:
        normalized = text.strip()
        if not normalized:
            continue
        if len(normalized) <= size:
            chunks.append({"page": page_num, "text": normalized})
            continue

        start = 0
        while start < len(normalized):
            end = min(len(normalized), start + size)
            if end < len(normalized):
                newline_pos = normalized.rfind("\n", start + size // 2, end)
                space_pos = normalized.rfind(" ", start + size // 2, end)
                cut = newline_pos if newline_pos > start else space_pos
                if cut > start:
                    end = cut
            piece = normalized[start:end].strip()
            if piece:
                chunks.append({"page": page_num, "text": piece})
            if end >= len(normalized):
                break
            start = max(end - ov, start + 1)

    return chunks


class DocumentRAGService:
    """
    Qdrant-backed Hybrid PDF RAG service for HomeOps household documents.

    - Stores chunked PDF text with both Dense (384-d) and Sparse vectors.
    - Scopes every search strictly by `household_id` payload filter.
    - Lazily syncs unindexed household documents from Node.js internal API.
    """

    def __init__(self) -> None:
        self.client: AsyncQdrantClient | None = None
        self._collection_ready = False

    def get_client(self) -> AsyncQdrantClient:
        if self.client is None:
            if settings.QDRANT_PATH and (not settings.QDRANT_API_KEY):
                self.client = AsyncQdrantClient(path=settings.QDRANT_PATH)
            else:
                self.client = AsyncQdrantClient(
                    url=settings.QDRANT_URL,
                    api_key=settings.QDRANT_API_KEY or None,
                    timeout=5.0,
                )
        return self.client

    async def ensure_collection(self) -> None:
        if self._collection_ready:
            return
        client = self.get_client()
        exists = await client.collection_exists(settings.QDRANT_COLLECTION)
        if not exists:
            await client.create_collection(
                collection_name=settings.QDRANT_COLLECTION,
                vectors_config={
                    "dense": models.VectorParams(
                        size=DENSE_DIM,
                        distance=models.Distance.COSINE,
                    )
                },
                sparse_vectors_config={
                    "sparse": models.SparseVectorParams()
                },
            )
            logger.info("Created Qdrant collection '%s'", settings.QDRANT_COLLECTION)
        # Ensure payload indexes exist for strict cloud filtering (Qdrant Cloud)
        for field_name, schema_type in (
            ("household_id", models.PayloadSchemaType.KEYWORD),
            ("document_id", models.PayloadSchemaType.INTEGER),
            ("appliance_id", models.PayloadSchemaType.INTEGER),
        ):
            try:
                await client.create_payload_index(
                    collection_name=settings.QDRANT_COLLECTION,
                    field_name=field_name,
                    field_schema=schema_type,
                )
            except Exception:
                pass
        self._collection_ready = True

    async def _download_document_bytes(self, household_id: str, document_id: int) -> bytes | None:
        url = (
            f"{settings.NODE_BACKEND_URL.rstrip('/')}/api/internal/households/"
            f"{household_id}/documents/{document_id}/download"
        )
        headers = {"X-Service-Key": settings.AI_SERVICE_SECRET}
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=headers)
                if resp.status_code == 200:
                    return resp.content
                logger.warning(
                    "Internal document download HTTP %d for household=%s doc=%s",
                    resp.status_code,
                    household_id,
                    document_id,
                )
        except httpx.RequestError as exc:
            logger.warning("Document download error for doc=%s: %s", document_id, str(exc))
        return None

    async def index_document(
        self,
        *,
        household_id: str,
        document_id: int,
        title: str,
        category: str,
        original_filename: str,
        appliance_id: int | None = None,
        description: str | None = None,
        file_extension: str | None = None,
        raw_bytes: bytes | None = None,
    ) -> int:
        """
        Extracts text, chunks it, computes Hybrid Dense+Sparse vectors, and upserts into Qdrant.
        Returns number of indexed chunks.
        """
        await self.ensure_collection()
        if raw_bytes is None:
            raw_bytes = await self._download_document_bytes(str(household_id), int(document_id))

        pages = extract_pages_from_bytes(raw_bytes or b"", file_extension or original_filename.split(".")[-1])
        chunks = chunk_document_pages(pages) if pages else []

        # Ensure metadata header chunk exists if file had no extractable text (e.g. scanned image)
        if not chunks:
            meta_text = f"Document Title: {title}\nCategory: {category}\nFilename: {original_filename}"
            if description:
                meta_text += f"\nDescription: {description}"
            chunks = [{"page": 1, "text": meta_text}]

        # Remove previous points for this document before re-upserting
        await self.delete_document(household_id=str(household_id), document_id=int(document_id))

        points: list[models.PointStruct] = []
        for idx, ch in enumerate(chunks):
            enriched_text = f"{title} ({category}) | {ch['text']}"
            point_id = str(
                uuid.uuid5(uuid.NAMESPACE_DNS, f"homeops:{household_id}:{document_id}:{idx}")
            )
            points.append(
                models.PointStruct(
                    id=point_id,
                    vector={
                        "dense": _embed_dense(enriched_text),
                        "sparse": _embed_sparse(enriched_text),
                    },
                    payload={
                        "household_id": str(household_id),
                        "document_id": int(document_id),
                        "appliance_id": int(appliance_id) if appliance_id is not None else None,
                        "title": title,
                        "category": category,
                        "original_filename": original_filename,
                        "page": ch["page"],
                        "chunk_index": idx,
                        "text": ch["text"],
                    },
                )
            )

        await self.get_client().upsert(
            collection_name=settings.QDRANT_COLLECTION,
            points=points,
            wait=True,
        )
        logger.info(
            "Indexed %d chunks in Qdrant for household=%s doc=%s (%s)",
            len(points),
            household_id,
            document_id,
            original_filename,
        )
        return len(points)

    async def delete_document(self, *, household_id: str, document_id: int) -> None:
        try:
            await self.ensure_collection()
            await self.get_client().delete(
                collection_name=settings.QDRANT_COLLECTION,
                points_selector=models.FilterSelector(
                    filter=models.Filter(
                        must=[
                            models.FieldCondition(
                                key="household_id",
                                match=models.MatchValue(value=str(household_id)),
                            ),
                            models.FieldCondition(
                                key="document_id",
                                match=models.MatchValue(value=int(document_id)),
                            ),
                        ]
                    )
                ),
            )
        except Exception as exc:
            logger.warning("Qdrant delete_document failed for doc=%s: %s", document_id, str(exc))

    async def sync_missing_documents(
        self,
        household_id: str,
        documents: list[dict[str, Any]],
    ) -> int:
        """
        Checks Qdrant for any document IDs in `documents` not yet indexed and indexes them lazily.
        Returns count of newly indexed documents.
        """
        if not documents:
            return 0
        await self.ensure_collection()

        indexed_ids: set[int] = set()
        try:
            scroll_res, _ = await self.get_client().scroll(
                collection_name=settings.QDRANT_COLLECTION,
                scroll_filter=models.Filter(
                    must=[
                        models.FieldCondition(
                            key="household_id",
                            match=models.MatchValue(value=str(household_id)),
                        )
                    ]
                ),
                limit=500,
                with_payload=["document_id"],
                with_vectors=False,
            )
            for pt in scroll_res:
                doc_id = (pt.payload or {}).get("document_id")
                if doc_id is not None:
                    indexed_ids.add(int(doc_id))
        except Exception as exc:
            logger.warning("Qdrant scroll check failed: %s", str(exc))

        newly_indexed = 0
        for doc in documents:
            doc_id = doc.get("id")
            if doc_id is None or int(doc_id) in indexed_ids:
                continue
            await self.index_document(
                household_id=str(household_id),
                document_id=int(doc_id),
                appliance_id=doc.get("appliance_id"),
                title=doc.get("title") or "Untitled Document",
                category=doc.get("category") or "other",
                original_filename=doc.get("original_filename") or "document.pdf",
                description=doc.get("description"),
                file_extension=doc.get("file_extension"),
            )
            newly_indexed += 1

        return newly_indexed

    async def search(
        self,
        *,
        household_id: str,
        query: str,
        appliance_id: int | None = None,
        top_k: int | None = None,
    ) -> list[dict[str, Any]]:
        """
        Performs Hybrid (Dense + Sparse RRF Fusion) search scoped strictly to `household_id`.
        """
        if not query or not query.strip():
            return []

        await self.ensure_collection()
        limit = top_k or settings.RAG_TOP_K

        must_conditions = [
            models.FieldCondition(
                key="household_id",
                match=models.MatchValue(value=str(household_id)),
            )
        ]
        if appliance_id is not None:
            must_conditions.append(
                models.FieldCondition(
                    key="appliance_id",
                    match=models.MatchValue(value=int(appliance_id)),
                )
            )

        query_filter = models.Filter(must=must_conditions)
        dense_vec = _embed_dense(query)
        sparse_vec = _embed_sparse(query)

        response = await self.get_client().query_points(
            collection_name=settings.QDRANT_COLLECTION,
            prefetch=[
                models.Prefetch(query=dense_vec, using="dense", filter=query_filter, limit=limit * 2),
                models.Prefetch(query=sparse_vec, using="sparse", filter=query_filter, limit=limit * 2),
            ],
            query=models.FusionQuery(fusion=models.Fusion.RRF),
            limit=limit,
            with_payload=True,
        )

        # If appliance-scoped search found nothing, retry across the whole household
        if not response.points and appliance_id is not None:
            return await self.search(
                household_id=household_id,
                query=query,
                appliance_id=None,
                top_k=limit,
            )

        results: list[dict[str, Any]] = []
        for pt in response.points:
            payload = pt.payload or {}
            results.append({
                "document_id": payload.get("document_id"),
                "appliance_id": payload.get("appliance_id"),
                "title": payload.get("title"),
                "category": payload.get("category"),
                "original_filename": payload.get("original_filename"),
                "page": payload.get("page", 1),
                "score": round(float(pt.score), 4),
                "text": payload.get("text", ""),
            })
        return results

    async def health_check(self) -> dict[str, Any]:
        try:
            collections = await asyncio.wait_for(
                self.get_client().get_collections(),
                timeout=1.5,
            )
            names = [c.name for c in collections.collections]
            count = 0
            if settings.QDRANT_COLLECTION in names:
                info = await asyncio.wait_for(
                    self.get_client().get_collection(settings.QDRANT_COLLECTION),
                    timeout=1.5,
                )
                count = int(info.points_count or 0)
            target = settings.QDRANT_PATH if (settings.QDRANT_PATH and not settings.QDRANT_API_KEY) else settings.QDRANT_URL
            return {
                "connected": True,
                "url": target,
                "collection": settings.QDRANT_COLLECTION,
                "indexed_chunks": count,
            }
        except Exception as exc:
            target = settings.QDRANT_PATH if (settings.QDRANT_PATH and not settings.QDRANT_API_KEY) else settings.QDRANT_URL
            return {
                "connected": False,
                "url": target,
                "error": str(exc) or type(exc).__name__,
            }

    async def close(self) -> None:
        if self.client is not None:
            await self.client.close()
            self.client = None


document_rag = DocumentRAGService()
