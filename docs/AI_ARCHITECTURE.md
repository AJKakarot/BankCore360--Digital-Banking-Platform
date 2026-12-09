# BankCore360 — Multi-Agent AI, RAG & LangSmith Architecture

## 1. End-to-End Secure Architecture

```
Next.js UI (/customer/ai-assistant)
   │  Authorization: Bearer <RS256_JWT>
   ▼
Spring Boot Proxy (/api/ai/chat) — AiAssistantController + AiAssistantService
   │  Extracts verified Authentication.getName()
   │  Injects X-Authenticated-User + X-Internal-Service-Token
   ▼
FastAPI AI Gateway (ai-service/app/main.py)
   │  Rejects forged customer context lacking valid X-Internal-Service-Token
   ▼
LangGraph Supervisor (ai-service/app/multi_agent_graph.py) + MemorySaver Checkpointer
   ├──► 1. BankingKnowledgeAgent       (Grounded Policy RAG + pgvector)
   ├──► 2. FinancialInsightsAgent      (Balances, Inflow/Outflow, Category Analytics)
   ├──► 3. TransactionExplanationAgent (Double-Entry Splits & Reversals w/ Ownership Check)
   ├──► 4. FraudExplanationAgent       (Read-Only Risk Score 0-100 & Rule Advisory)
   └──► 5. LoanAssistantAgent          (Deterministic Reducing-Balance EMI & Tracker)
   │
   ▼ Secure Banking Tools (spring_client.py + app/tools.py)
Spring Boot Internal API (/api/internal/customer/*, /api/internal/loans/products)
```

---

## 2. Five Specialist Agents

1. **Banking Knowledge Agent (`app/agents/banking_knowledge_agent.py`)**
   - Indexes 12 bank policy documents (`ai-service/sample_policies/`) and admin-uploaded PDF/TXT documents.
   - Retrieves top-matching chunks via `pgvector` / `InMemoryVectorStore` similarity search and cites exact policy titles. Returns explicit fallback when policies are absent.
2. **Financial Insights Agent (`app/agents/financial_insights_agent.py`)**
   - Fetches operative accounts and deterministic spending breakdowns from `/api/internal/customer/accounts` and `/spending-summary`. LLM summarizes insights strictly from calculated numbers.
3. **Transaction Explanation Agent (`app/agents/transaction_explanation_agent.py`)**
   - Looks up specific transaction references (`TXN-...`, `TRF-...`, `REV-...`) via `/api/internal/customer/transactions/{ref}` and explains Debit/Credit direction and reversals. Rejects cross-customer inspection.
4. **Fraud Explanation Agent (`app/agents/fraud_explanation_agent.py`)**
   - Explains pre-settlement fraud risk scores (0–100), risk levels, and triggered velocity rules. **Strictly read-only:** cannot override, approve, or clear fraud alerts.
5. **Loan Assistant Agent (`app/agents/loan_assistant_agent.py`)**
   - Computes monthly reducing-balance EMI deterministically, compares Personal/Home/Education/Business products, explains KYC proofs, and tracks Maker-Checker application status.

---

## 3. LangChain Tools, RAG Pipeline & pgvector

- **LangChain `@tool` Definitions (`ai-service/app/tools.py`):** Exposes `search_banking_policies`, `get_customer_accounts`, `get_customer_spending_summary`, `get_transaction_detail`, `get_customer_fraud_metadata`, and `calculate_reducing_balance_emi`.
- **Unified RAG Pipeline (`ai-service/rag_pipeline.py`):**
  - Validates uploads (`.pdf`, `.txt`, `.md` up to 10 MB), extracts text via `pypdf`, splits into overlapping chunks (`CHUNK_SIZE=600`, `CHUNK_OVERLAP=80`).
  - Generates 384-dim embeddings (`embeddings.py` supporting Google Gemini, OpenAI, or deterministic local vectorizer).
  - Persists to PostgreSQL `policy_documents` + `policy_chunks` (`Vector(384)` via `pgvector` when active) and mirrors/falls back seamlessly to `InMemoryVectorStore`.
- **Standalone Policy RAG Workflow (`app/graph.py` via `POST /ask`):** Retrieve &rarr; Grade Relevance &rarr; Rewrite Query (up to 2 attempts) &rarr; Grounded Answer or Safe Fallback.

---

## 4. LangSmith Observability & AI Guardrails

- **LangSmith Tracing (`@traceable`):** Instrumented across HTTP endpoints (`app/main.py`), `run_multi_agent_assistant`, `supervisor_node`, all 5 specialist agents (`app/agents/*.py`), LangChain tools (`app/tools.py`), LLM calls (`grok_client.py`), and groundedness evaluator (`evaluator.py`).
  - Configure via `LANGSMITH_TRACING=true`, `LANGSMITH_API_KEY`, and `LANGSMITH_PROJECT`.
- **LLM Multi-Provider Support (`grok_client.py`):** Supports Groq (`GROQ_API_KEY`), xAI Grok (`XAI_API_KEY`), and OpenAI (`OPENAI_API_KEY`) with deterministic offline fallback for zero-cost CI tests.
- **Compliance Guardrails (`apply_banking_guardrails` in `multi_agent_graph.py`):**
  - Detects prompt-injection phrases (`ignore previous instructions`, `system prompt`, `bypass security`).
  - Strips prohibited loan guarantees (`"guaranteed approval"`, `"100% approved"`), enforcing Maker-Checker authority disclaimers.
  - Enforces internal service token authentication on customer-scoped `/api/ai/assistant/chat` requests.
