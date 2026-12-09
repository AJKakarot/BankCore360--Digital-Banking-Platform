"""
Tests for LangGraph Policy RAG Chatbot Workflow.
"""

import pytest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.policy_chat import run_policy_chat
from rag_pipeline import rag_pipeline


@pytest.fixture(autouse=True)
def ensure_policies_seeded():
    rag_pipeline.seed_sample_policies()


@pytest.mark.anyio
async def test_workflow_eligibility_intent():
    res = await run_policy_chat("What is the minimum income to qualify for a personal loan?")
    assert res["intent"] == "POLICY_RAG"
    assert len(res["response"]) > 20
    assert "educational ai banking assistant" in res["disclaimer"].lower()


@pytest.mark.anyio
async def test_workflow_documentation_intent():
    res = await run_policy_chat("Which documents do I need to upload for KYC?")
    assert res["intent"] == "POLICY_RAG"
    assert "PAN" in res["response"] or "kyc" in res["response"].lower()
    assert len(res["sources"]) >= 1


@pytest.mark.anyio
async def test_workflow_emi_intent():
    res = await run_policy_chat("How is the monthly reducing balance EMI calculated?")
    assert res["intent"] == "POLICY_RAG"
    assert "reducing" in res["response"].lower() or "emi" in res["response"].lower()


@pytest.mark.anyio
async def test_workflow_policy_questions():
    questions = [
        "What documents are required for an education loan?",
        "What are the account maintenance charges?",
        "What is the loan eligibility criteria?",
        "What is the Maker-Checker approval process?",
    ]
    for q in questions:
        res = await run_policy_chat(q)
        assert res["response"] is not None and len(res["response"]) > 20
        assert res["disclaimer"] is not None
