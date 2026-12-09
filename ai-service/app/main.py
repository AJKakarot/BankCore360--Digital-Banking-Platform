import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List

try:
    from langsmith import traceable
except ImportError:
    def traceable(*args, **kwargs):
        def decorator(f):
            return f
        return decorator

from .graph import run_policy_graph
from .policy_chat import run_policy_chat
from .vector_viz import build_vector_space_payload
from database import memory_vector_store, db_manager
from rag_pipeline import rag_pipeline
from eligibility import evaluate_eligibility
from document_intelligence import extract_document_information
from schemas import (
    EligibilityExplanationRequest,
    EligibilityExplanationResponse,
    DocumentExtractionRequest,
    DocumentExtractionResponse,
    PolicyDocumentResponse,
    PolicyDocumentDetailResponse,
    PolicyChunkResponse,
    PolicyTextUploadRequest,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    rag_pipeline.seed_sample_policies()
    yield


app = FastAPI(
    title="BankCore360 AI Banking Policy Assistant",
    description="RAG-powered Banking Policy Chatbot & Admin Policy Vector Store for BankCore360",
    lifespan=lifespan,
)

cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:8080").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=r"https://.*\.vercel\.app|https://.*\.onrender\.com|https://(.*\.)?ajeetgupta\.com|http://localhost:\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class QuestionRequest(BaseModel):
    question: str


class ChatRequestDto(BaseModel):
    message: Optional[str] = None
    question: Optional[str] = None
    category: Optional[str] = None
    loanType: Optional[str] = None


def _to_policy_response(doc: dict) -> PolicyDocumentResponse:
    return PolicyDocumentResponse(
        id=doc["id"],
        title=doc["title"],
        filename=doc["filename"],
        category=doc["category"],
        loanType=doc.get("loan_type"),
        version=doc["version"],
        isActive=doc["is_active"],
        ingestionStatus=doc.get("ingestion_status", "INDEXED"),
        chunkCount=doc["chunk_count"],
        uploadedBy=doc["uploaded_by"],
        uploadedAt=doc["uploaded_at"],
    )


@app.get("/")
def home():
    return {
        "message": "BankCore360 AI Policy Assistant is running!",
        "activePolicies": len([d for d in memory_vector_store.documents.values() if d.get("is_active")]),
    }


@app.get("/api/ai/health")
@app.get("/ai/health")
def health_check():
    rag_pipeline.seed_sample_policies()
    return {
        "status": "UP",
        "service": "BankCore360 AI Banking Policy Assistant",
        "framework": "LangGraph Policy RAG",
        "postgresConnected": db_manager.use_postgres,
        "activePolicies": len([d for d in memory_vector_store.documents.values() if d.get("is_active")]),
    }


@app.post("/ask")
@traceable(name="banking-policy-rag")
def ask_question(request: QuestionRequest):
    try:
        question = request.question.strip()
        if not question:
            raise HTTPException(status_code=422, detail="Question cannot be empty")
        return run_policy_graph(question)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=502, detail="Policy assistant request failed")


@app.post("/api/ai/chat")
@app.post("/api/ai/assistant/chat")
@traceable(name="banking-policy-chat")
async def chat_endpoint(request: ChatRequestDto):
    raw_query = request.message if request.message is not None else request.question
    if raw_query is None or not raw_query.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Query message cannot be empty")

    return await run_policy_chat(
        query=raw_query.strip(),
        category=request.category,
        loan_type=request.loanType,
    )


@app.post("/api/ai/loan/eligibility-explanation", response_model=EligibilityExplanationResponse, tags=["Calculations"])
def calculate_and_explain_eligibility(req: EligibilityExplanationRequest):
    return evaluate_eligibility(req)


@app.post("/api/ai/documents/extract", response_model=DocumentExtractionResponse, tags=["Document Intelligence"])
def extract_document(req: DocumentExtractionRequest):
    return extract_document_information(req)


@app.get("/api/ai/vectors", tags=["Vector Visualization"])
def get_vector_space(highlightDocId: Optional[int] = None):
    rag_pipeline.seed_sample_policies()
    return build_vector_space_payload(highlight_doc_id=highlightDocId)


# ====================================================
# ADMIN POLICY MANAGEMENT (File Upload & Text Insert)
# ====================================================

@app.get("/api/ai/admin/policies", response_model=List[PolicyDocumentResponse], tags=["Admin Policies"])
def list_policies():
    rag_pipeline.seed_sample_policies()
    return [_to_policy_response(d) for d in memory_vector_store.list_documents()]


@app.post("/api/ai/admin/policies/text", response_model=PolicyDocumentResponse, tags=["Admin Policies"])
def add_text_policy(req: PolicyTextUploadRequest):
    try:
        doc = rag_pipeline.ingest_text(
            title=req.title,
            text=req.text,
            category=req.policyCategory,
            loan_type=req.loanType,
            version=req.version,
            uploaded_by=req.adminUsername,
        )
        return _to_policy_response(doc)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/ai/admin/policies/upload", response_model=PolicyDocumentResponse, tags=["Admin Policies"])
async def upload_policy_document(
    file: UploadFile = File(...),
    title: str = Form(...),
    policyCategory: str = Form(...),
    loanType: Optional[str] = Form(None),
    version: str = Form("1.0"),
    adminUsername: str = Form("ADMIN"),
):
    contents = await file.read()
    try:
        doc = rag_pipeline.ingest_document(
            file_bytes=contents,
            filename=file.filename or "policy.txt",
            title=title,
            category=policyCategory,
            loan_type=loanType,
            version=version,
            uploaded_by=adminUsername,
        )
        return _to_policy_response(doc)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/ai/admin/policies/{doc_id}", response_model=PolicyDocumentDetailResponse, tags=["Admin Policies"])
def get_policy_document(doc_id: int):
    doc = memory_vector_store.get_document(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail=f"Policy document ID {doc_id} not found.")

    doc_chunks = [
        PolicyChunkResponse(
            chunkId=c["id"],
            documentId=c["document_id"],
            chunkIndex=c["chunk_index"],
            pageNumber=c.get("page_number", 1),
            content=c["content"],
            category=c.get("category", doc.get("category", "Policy")),
            version=c.get("version", doc.get("version", "1.0")),
            isActive=c["is_active"],
        )
        for c in memory_vector_store.chunks
        if c["document_id"] == doc_id
    ]

    return PolicyDocumentDetailResponse(
        id=doc["id"],
        title=doc["title"],
        filename=doc["filename"],
        category=doc["category"],
        loanType=doc.get("loan_type"),
        version=doc["version"],
        isActive=doc["is_active"],
        ingestionStatus=doc.get("ingestion_status", "INDEXED"),
        chunkCount=len(doc_chunks),
        uploadedBy=doc["uploaded_by"],
        uploadedAt=doc["uploaded_at"],
        chunks=doc_chunks,
    )


@app.patch("/api/ai/admin/policies/{doc_id}/deactivate", response_model=PolicyDocumentResponse, tags=["Admin Policies"])
def deactivate_policy(doc_id: int):
    doc = memory_vector_store.set_document_active(doc_id, False)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    db_manager.update_document_active_pgvector(doc_id, False)
    return _to_policy_response(doc)


@app.patch("/api/ai/admin/policies/{doc_id}/publish", response_model=PolicyDocumentResponse, tags=["Admin Policies"])
def publish_policy(doc_id: int):
    doc = memory_vector_store.set_document_active(doc_id, True)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    db_manager.update_document_active_pgvector(doc_id, True)
    return _to_policy_response(doc)


@app.delete("/api/ai/admin/policies/{doc_id}", tags=["Admin Policies"])
def delete_policy(doc_id: int):
    mem_deleted = memory_vector_store.delete_document(doc_id)
    pg_deleted = db_manager.delete_document_pgvector(doc_id)
    if not mem_deleted and not pg_deleted:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"message": f"Policy {doc_id} successfully deleted from database and vector store."}


@app.delete("/api/ai/admin/policies", tags=["Admin Policies"])
def delete_all_policies():
    mem_count = memory_vector_store.clear_all_documents()
    pg_count = db_manager.delete_all_documents_pgvector()
    count = max(mem_count, pg_count)
    return {"deletedCount": count, "message": f"Deleted all {count} policies from database and vector store."}
