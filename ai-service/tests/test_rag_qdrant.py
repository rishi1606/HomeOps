from pathlib import Path
import pytest
from unittest.mock import AsyncMock, patch

from app.services.rag import (
    DocumentRAGService,
    chunk_document_pages,
    extract_pages_from_bytes,
    _embed_dense,
    _embed_sparse,
)
from app.graph.nodes.warranty import document_warranty_node
from app.prompts.warranty import WarrantyDocumentAnalysis, WarrantyCoverageStatus
from app.graph.state import HouseholdAgentState
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableLambda
from unittest.mock import MagicMock


def test_pdf_extraction_and_chunking_sample_invoices():
    """Verifies real PDF text extraction and vector generation on sample HomeOps invoices."""
    root = Path(__file__).resolve().parent.parent.parent
    kent_pdf = root / "sample_documents" / "Kent_Water_Purifier_Invoice.pdf"
    samsung_pdf = root / "sample_documents" / "Samsung_Refrigerator_Invoice.pdf"

    assert kent_pdf.exists()
    assert samsung_pdf.exists()

    kent_pages = extract_pages_from_bytes(kent_pdf.read_bytes(), "pdf")
    assert len(kent_pages) == 1
    assert "CRO-KNT-2024-11209" in kent_pages[0][1]
    assert "9278-10-1010" in kent_pages[0][1]

    samsung_pages = extract_pages_from_bytes(samsung_pdf.read_bytes(), "pdf")
    assert len(samsung_pages) == 1
    assert "REL-MUM-2024-88419" in samsung_pages[0][1]
    assert "10 Years Warranty on Digital Inverter Compressor" in samsung_pages[0][1]

    chunks = chunk_document_pages(samsung_pages, chunk_size=300, overlap=60)
    assert len(chunks) >= 2

    dense = _embed_dense(chunks[0]["text"])
    assert len(dense) == 384
    sparse = _embed_sparse(chunks[0]["text"])
    assert len(sparse.indices) > 0


@pytest.mark.asyncio
async def test_warranty_node_includes_qdrant_rag_citations():
    """Verifies document_warranty_node syncs/searches Qdrant and returns PDF citations."""
    mock_appliance = {
        "id": 2,
        "name": "Samsung 580L French Door Smart Refrigerator",
        "brand": "Samsung",
        "warranty_status": "active",
    }
    mock_detail = {
        **mock_appliance,
        "warranties": [
            {
                "id": 2,
                "warranty_type": "manufacturer",
                "provider": "Samsung India Care",
                "start_date": "2024-02-15",
                "end_date": "2027-01-26",
                "status": "active",
            }
        ],
        "service_history": [],
    }
    mock_docs = [
        {
            "id": 2,
            "appliance_id": 2,
            "title": "Samsung Refrigerator Invoice",
            "category": "invoice",
            "original_filename": "Samsung_Refrigerator_Invoice.pdf",
            "file_extension": "pdf",
        }
    ]
    mock_rag_hits = [
        {
            "document_id": 2,
            "appliance_id": 2,
            "title": "Samsung Refrigerator Invoice",
            "category": "invoice",
            "original_filename": "Samsung_Refrigerator_Invoice.pdf",
            "page": 1,
            "score": 0.92,
            "text": "Store: Reliance Digital, Phoenix Marketcity, Mumbai | Invoice No: REL-MUM-2024-88419 | 10 Years Warranty on Digital Inverter Compressor.",
        }
    ]

    mock_analysis = WarrantyDocumentAnalysis(
        appliance_identified="Samsung 580L French Door Smart Refrigerator",
        coverage_status=WarrantyCoverageStatus.ACTIVE,
        expiry_date="2027-01-26",
        provider="Samsung India Care",
        summary="Active warranty and 10-year compressor coverage verified in Reliance Digital invoice REL-MUM-2024-88419.",
        recommended_action="Contact Samsung helpline 1800-40-7267864 with invoice REL-MUM-2024-88419.",
        resident_response="Your Samsung refrigerator was bought at Reliance Digital (Invoice REL-MUM-2024-88419) and includes a 10-year warranty on the Digital Inverter Compressor.",
    )

    state: HouseholdAgentState = {
        "messages": [HumanMessage(content="Where did we buy our Samsung refrigerator and how long is the compressor warranty?")],
        "household_id": "3",
        "user_id": "usr_rishi",
        "user_role": "admin",
        "request_id": "req_rag_001",
        "next_step": "DOCUMENT_WARRANTY",
        "routed_specialist": None,
        "appliance_name": "Samsung Refrigerator",
        "matched_appliance": None,
        "warranty_details": None,
        "matched_documents": None,
        "diagnosis_summary": None,
        "requires_approval": False,
        "proposed_action": None,
        "final_response": None,
    }

    mock_llm = RunnableLambda(lambda prompt_val: mock_analysis)

    with patch("app.graph.nodes.warranty.fetch_household_appliances", new_callable=AsyncMock, return_value=[mock_appliance]), \
         patch("app.graph.nodes.warranty.fetch_appliance_details", new_callable=AsyncMock, return_value=mock_detail), \
         patch("app.graph.nodes.warranty.fetch_household_documents", new_callable=AsyncMock, return_value=mock_docs), \
         patch("app.graph.nodes.warranty.document_rag.sync_missing_documents", new_callable=AsyncMock, return_value=1), \
         patch("app.graph.nodes.warranty.document_rag.search", new_callable=AsyncMock, return_value=mock_rag_hits), \
         patch("app.graph.nodes.warranty.get_chat_model") as mock_get_model:

        mock_chat = MagicMock()
        mock_chat.with_structured_output.return_value = mock_llm
        mock_get_model.return_value = mock_chat

        result = await document_warranty_node(state)
        assert result["warranty_details"]["citations"][0]["document_id"] == 2
        assert "REL-MUM-2024-88419" in result["final_response"]
