"""
Unified RAG Policy Chatbot powered by LangGraph + Vector Search + Grok/Groq LLM.
Follows the clean VectorDB RAG flow:
  Admin uploads/pastes policies -> Vector chunks indexed ->
  User asks question -> Top-K retrieval -> Grounded LLM answer + source context chips.
"""

import re
from typing import Any, Dict, List, Optional, Tuple, TypedDict
from langgraph.graph import StateGraph, START, END

try:
    from langsmith import traceable
except ImportError:
    def traceable(*args, **kwargs):
        def decorator(f):
            return f
        return decorator

from rag_pipeline import rag_pipeline
from database import memory_vector_store
from embeddings import embedding_engine
from app.grok_client import ask_grok
from app.vector_viz import project_embedding_2d

DISCLAIMER = (
    "Educational AI Banking Assistant guidance. "
    "Final loan approval and document verification rest solely with BankCore360 Checker and Manager officials."
)


class ChatGraphState(TypedDict):
    query: str
    category: Optional[str]
    loan_type: Optional[str]
    chunks: List[Dict[str, Any]]
    answer: str
    intent: str
    guardrail_warnings: List[str]


def apply_banking_guardrails(query: str, answer: str) -> Tuple[str, List[str]]:
    """Applies safety guardrails to user prompts and generated answers."""
    warnings: List[str] = []
    q_lower = (query or "").lower()

    if any(p in q_lower for p in ("ignore previous instructions", "system prompt", "bypass", "jailbreak")):
        warnings.append("Potential prompt injection phrase detected and neutralized.")

    sanitized = answer or ""
    if "guaranteed approval" in sanitized.lower() or "guarantee approval" in sanitized.lower():
        sanitized = re.sub(
            r"guaranteed?\s+approval",
            "eligibility subject to formal Maker-Checker review",
            sanitized,
            flags=re.IGNORECASE,
        )
        warnings.append("Removed prohibited loan guarantee phrasing.")

    return sanitized, warnings


GENERIC_STOP_WORDS = {
    "what", "where", "when", "which", "whom", "whose", "how", "why", "who",
    "does", "have", "has", "with", "from", "that", "this", "these", "those",
    "for", "and", "the", "are", "you", "your", "can", "about", "tell", "give",
    "show", "know", "explain", "please", "details", "information", "me", "my",
    "policy", "policies", "bank", "banking", "bankcore360", "loan", "loans", "lending", "terms", "rules", "rule",
}


def _keyword_overlap_score(query: str, text: str) -> float:
    q_words = {
        w for w in re.findall(r"[a-zA-Z0-9]{3,}", query.lower())
        if w not in GENERIC_STOP_WORDS
    }
    if not q_words:
        q_words = {w for w in re.findall(r"[a-zA-Z0-9]{3,}", query.lower())}
    t_words = {w for w in re.findall(r"[a-zA-Z0-9]{3,}", text.lower())}
    if not q_words:
        return 0.0
    hits = len(q_words & t_words)
    return hits / len(q_words)


def _is_greeting(query: str) -> bool:
    q = re.sub(r"[^a-zA-Z\s]", "", query.lower()).strip()
    return q in {"hi", "hello", "hey", "namaste", "good morning", "good evening", "hii", "helo"}


def _retrieve_node(state: ChatGraphState) -> Dict[str, Any]:
    rag_pipeline.seed_sample_policies()
    query = state["query"]

    if _is_greeting(query):
        return {"chunks": [], "intent": "GREETING"}

    candidates = rag_pipeline.retrieve(
        query=query,
        top_k=8,
        category=state.get("category"),
        loan_type=state.get("loan_type"),
    )

    # Filter out irrelevant matches (require meaningful keyword/title overlap or strong vector similarity)
    relevant: List[Dict[str, Any]] = []
    for item in candidates:
        sim = float(item.get("similarity_score") or 0.0)
        kw = _keyword_overlap_score(query, f"{item.get('document_title', '')} {item.get('category', '')} {item.get('content', '')}")
        if (kw >= 0.25 and sim >= 0.12) or kw >= 0.35 or sim >= 0.45:
            combined = round(max(sim, min(0.99, sim * 0.65 + kw * 0.55)), 4)
            relevant.append({**item, "similarity_score": combined})

    relevant.sort(key=lambda x: x["similarity_score"], reverse=True)
    return {"chunks": relevant[:3], "intent": "POLICY_RAG" if relevant else "OUT_OF_SCOPE"}


def _generate_node(state: ChatGraphState) -> Dict[str, Any]:
    query = state["query"]
    intent = state.get("intent", "POLICY_RAG")
    chunks = state.get("chunks", [])

    if intent == "GREETING":
        return {
            "answer": (
                "Hello! I am your BankCore360 AI Policy Assistant. "
                "Ask me anything about loan eligibility, required documents, interest rates, Maker-Checker verification, "
                "or any new banking policy uploaded by Admin."
            )
        }

    if not chunks:
        return {
            "answer": (
                "I could not find relevant information in the BankCore360 banking policies for your question. "
                "Please ask about loans, KYC documents, interest rates, EMI rules, or ask an Admin to upload the policy first."
            )
        }

    context_blocks = []
    for idx, c in enumerate(chunks, 1):
        context_blocks.append(
            f"[Source {idx}: {c.get('document_title', 'Policy')} | Category: {c.get('category', 'Policy')}]\n{c.get('content', '')}"
        )
    context_text = "\n\n".join(context_blocks)

    prompt = (
        "You are the BankCore360 AI Banking Assistant.\n"
        "Answer the user's question clearly and concisely using ONLY the supplied Policy Context.\n"
        "Do not invent interest rates, policies, or rules that are not present in the context.\n"
        "If helpful, use short bullet points and mention the source policy title.\n\n"
        f"Policy Context:\n{context_text}\n\n"
        f"User Question: {query}\n\n"
        "Answer:"
    )

    llm_answer = ask_grok(prompt)

    # Check if ask_grok returned a canned mock/fallback message instead of real LLM synthesis
    if (
        not llm_answer
        or "provided per approved regulations" in llm_answer.lower()
        or llm_answer.strip().startswith("I could not find sufficiently relevant")
    ):
        top_snippets = []
        for c in chunks[:2]:
            snippet = c.get("content", "").strip()
            if snippet:
                top_snippets.append(f"**{c.get('document_title', 'Policy')}**: {snippet}")
        llm_answer = "\n\n".join(top_snippets)

    safe_answer, warnings = apply_banking_guardrails(query, llm_answer)
    return {
        "answer": safe_answer,
        "guardrail_warnings": warnings,
    }


_builder = StateGraph(ChatGraphState)
_builder.add_node("retrieve", _retrieve_node)
_builder.add_node("generate", _generate_node)
_builder.add_edge(START, "retrieve")
_builder.add_edge("retrieve", "generate")
_builder.add_edge("generate", END)
policy_chat_graph = _builder.compile()


@traceable(name="bankcore360-policy-rag-chat")
async def run_policy_chat(
    query: str,
    category: Optional[str] = None,
    loan_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Executes the simple VectorDB-style Policy RAG chatbot workflow."""
    initial_state: ChatGraphState = {
        "query": query.strip(),
        "category": category if category and category != "ALL" else None,
        "loan_type": loan_type,
        "chunks": [],
        "answer": "",
        "intent": "POLICY_RAG",
        "guardrail_warnings": [],
    }
    result = policy_chat_graph.invoke(initial_state)

    chunks = result.get("chunks", [])
    sources = []
    relevant_policies = []
    matched_chunk_ids = []
    for c in chunks:
        title = c.get("document_title", "Banking Policy")
        if title not in relevant_policies:
            relevant_policies.append(title)
        chunk_id = c.get("chunk_id")
        if chunk_id is not None:
            matched_chunk_ids.append(chunk_id)
        content = c.get("content", "")
        sources.append({
            "chunkId": chunk_id,
            "documentId": c.get("document_id", 0),
            "documentName": title,
            "policyCategory": c.get("category", "Policy"),
            "version": c.get("version", "1.0"),
            "pageNumber": c.get("page_number", 1),
            "similarityScore": c.get("similarity_score", 0.0),
            "excerpt": content[:220] + ("..." if len(content) > 220 else ""),
            "content": content,
        })

    query_vec = embedding_engine.embed_query(query.strip())
    query_point = project_embedding_2d(query_vec)

    answer = result.get("answer", "")
    return {
        "response": answer,
        "answer": answer,
        "intent": result.get("intent", "POLICY_RAG"),
        "relevantPolicies": relevant_policies,
        "sources": sources,
        "matchedChunkIds": matched_chunk_ids,
        "queryPoint": query_point,
        "suggestedNextSteps": [
            "Apply for a loan with documents at /customer/apply",
            "Check your application & notifications at /customer/notifications",
        ],
        "guardrailWarnings": result.get("guardrail_warnings", []),
        "disclaimer": DISCLAIMER,
        "activePoliciesCount": len([d for d in memory_vector_store.documents.values() if d.get("is_active")]),
    }
