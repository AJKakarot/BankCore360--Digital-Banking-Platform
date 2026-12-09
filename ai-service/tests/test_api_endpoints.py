"""
Tests for FastAPI HTTP Endpoints (Admin Policy Management & Customer Assistant).
"""

import io
import pytest
import sys
from pathlib import Path
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app
from database import memory_vector_store
from rag_pipeline import rag_pipeline

@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c

def test_health_endpoint(client):
    res = client.get("/api/ai/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "UP"
    assert "BankCore360" in data["service"]

def test_chat_endpoint(client):
    payload = {
        "message": "What is the minimum monthly salary requirement?",
        "category": "Loan Eligibility Policy"
    }
    res = client.post("/api/ai/chat", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert "response" in data
    assert "intent" in data
    assert "disclaimer" in data

def test_chat_endpoint_empty_message(client):
    res = client.post("/api/ai/chat", json={"message": "   "})
    assert res.status_code == 400

def test_loan_eligibility_explanation_endpoint(client):
    payload = {
        "loanType": "PERSONAL",
        "monthlyIncome": 50000.0,
        "existingMonthlyEmi": 5000.0,
        "requestedAmount": 200000.0,
        "desiredTenureMonths": 24
    }
    res = client.post("/api/ai/loan/eligibility-explanation", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert "indicativeStatus" in data
    assert data["calculations"]["monthlyEmi"] > 0
    assert data["calculations"]["foirPercent"] > 0

def test_document_extraction_endpoint(client):
    payload = {
        "documentType": "PAN",
        "simulatedDocumentText": "INCOME TAX DEPARTMENT ABCDE9999Z NAME: RAHUL VERMA DOB: 01/01/1995",
        "applicantName": "Rahul Verma"
    }
    res = client.post("/api/ai/documents/extract", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["isSyntheticallyValid"] is True
    assert "panNumber" in data["extractedFields"]

def test_admin_policy_upload_and_lifecycle(client):
    policy_text = (
        "BANKCORE360 TEMPORARY POLICY\n\n"
        "This is an administrative test policy document.\n"
        "Minimum score requirement is 680."
    ).encode("utf-8")

    # 1. Upload
    files = {"file": ("test_policy.txt", io.BytesIO(policy_text), "text/plain")}
    data = {
        "title": "Admin Test Policy",
        "policyCategory": "Personal Loan Policy",
        "loanType": "PERSONAL",
        "version": "1.0",
        "adminUsername": "ADMIN_TEST"
    }
    res = client.post("/api/ai/admin/policies/upload", files=files, data=data)
    assert res.status_code == 200
    doc = res.json()
    doc_id = doc["id"]
    assert doc["title"] == "Admin Test Policy"
    assert doc["isActive"] is True

    # 2. Get Details
    res = client.get(f"/api/ai/admin/policies/{doc_id}")
    assert res.status_code == 200
    assert len(res.json()["chunks"]) >= 1

    # 3. Deactivate
    res = client.patch(f"/api/ai/admin/policies/{doc_id}/deactivate")
    assert res.status_code == 200
    assert res.json()["isActive"] is False

    # 4. Re-publish
    res = client.patch(f"/api/ai/admin/policies/{doc_id}/publish")
    assert res.status_code == 200
    assert res.json()["isActive"] is True

    # 5. Delete
    res = client.delete(f"/api/ai/admin/policies/{doc_id}")
    assert res.status_code == 200

    # 6. Verify 404 after deletion
    res = client.get(f"/api/ai/admin/policies/{doc_id}")
    assert res.status_code == 404


def test_admin_adds_text_policy_and_user_queries_it(client):
    payload = {
        "title": "Green Solar Roof Loan Scheme 2026",
        "text": (
            "BankCore360 Green Solar Roof Loan offers special financing at 7.25% per annum "
            "with zero processing fee for residential rooftop solar installations up to ₹6,00,000."
        ),
        "policyCategory": "Home Loan Policy",
        "version": "1.0",
        "adminUsername": "admin",
    }
    res = client.post("/api/ai/admin/policies/text", json=payload)
    assert res.status_code == 200
    created = res.json()
    doc_id = created["id"]

    try:
        list_res = client.get("/api/ai/admin/policies")
        assert list_res.status_code == 200
        assert any(p["id"] == doc_id for p in list_res.json())

        chat_res = client.post("/api/ai/chat", json={"message": "What is the interest rate for Green Solar Roof Loan?"})
        assert chat_res.status_code == 200
        chat_data = chat_res.json()
        assert "7.25%" in chat_data["response"] or "solar" in chat_data["response"].lower()
        assert len(chat_data["sources"]) >= 1
    finally:
        client.delete(f"/api/ai/admin/policies/{doc_id}")


def test_vector_constellation_and_query_star_projection(client):
    payload = {
        "title": "EV Bike Green Financing 2026",
        "text": "BankCore360 offers Electric Two-Wheeler EV loans at 8.10% interest with 90% on-road financing.",
        "policyCategory": "Personal Loan Policy",
        "version": "1.0",
        "adminUsername": "admin",
    }
    res = client.post("/api/ai/admin/policies/text", json=payload)
    assert res.status_code == 200
    doc_id = res.json()["id"]

    try:
        vec_res = client.get(f"/api/ai/vectors?highlightDocId={doc_id}")
        assert vec_res.status_code == 200
        vec_data = vec_res.json()
        assert vec_data["totalChunks"] >= 1
        highlighted = [p for p in vec_data["points"] if p["documentId"] == doc_id]
        assert len(highlighted) >= 1
        assert all(p["isNew"] is True for p in highlighted)
        assert all(0 <= p["x"] <= 100 and 0 <= p["y"] <= 100 for p in highlighted)

        chat_res = client.post("/api/ai/chat", json={"message": "What is the interest rate on Electric Two-Wheeler EV loans?"})
        assert chat_res.status_code == 200
        chat_data = chat_res.json()
        assert chat_data.get("queryPoint") is not None
        assert 0 <= chat_data["queryPoint"]["x"] <= 100
        assert 0 <= chat_data["queryPoint"]["y"] <= 100
        assert isinstance(chat_data.get("matchedChunkIds"), list)
        assert len(chat_data["matchedChunkIds"]) >= 1
    finally:
        client.delete(f"/api/ai/admin/policies/{doc_id}")


def test_delete_all_policies_stays_empty(client):
    from rag_pipeline import rag_pipeline

    try:
        del_res = client.delete("/api/ai/admin/policies")
        assert del_res.status_code == 200
        assert "deletedCount" in del_res.json()

        list_res = client.get("/api/ai/admin/policies")
        assert list_res.status_code == 200
        assert list_res.json() == []
    finally:
        memory_vector_store.suppress_auto_seed = False
        rag_pipeline.seed_sample_policies()


def test_short_custom_admin_policy_search_and_delete(client):
    payload = {
        "title": "empolee info",
        "text": "ajeet is backend developer..",
        "policyCategory": "General Banking Policy",
        "version": "1.0",
        "adminUsername": "dev_admin",
    }
    res = client.post("/api/ai/admin/policies/text", json=payload)
    assert res.status_code == 200
    doc_id = res.json()["id"]

    try:
        # Query by title
        res1 = client.post("/api/ai/chat", json={"message": "tell me about empolee info"})
        assert res1.status_code == 200
        d1 = res1.json()
        assert len(d1["sources"]) >= 1
        assert any(s["documentId"] == doc_id for s in d1["sources"])
        assert "ajeet" in d1["response"].lower()

        # Query by content
        res2 = client.post("/api/ai/chat", json={"message": "who is ajeet"})
        assert res2.status_code == 200
        d2 = res2.json()
        assert any(s["documentId"] == doc_id for s in d2["sources"])
        assert "backend developer" in d2["response"].lower()

        # Delete policy -> must disappear from DB/vector search immediately
        del_res = client.delete(f"/api/ai/admin/policies/{doc_id}")
        assert del_res.status_code == 200

        res3 = client.post("/api/ai/chat", json={"message": "tell me about empolee info"})
        assert res3.status_code == 200
        assert res3.json()["sources"] == []
    finally:
        client.delete(f"/api/ai/admin/policies/{doc_id}")




