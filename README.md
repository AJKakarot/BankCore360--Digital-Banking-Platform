# BankCore360 — Enterprise Digital Banking & Multi-Agent AI Platform

**BankCore360** is a production-oriented **Digital Banking Core, Real-Time Fraud Engine, and Multi-Agent AI Banking Assistant** engineered with **Java 21**, **Spring Boot 3.4.3**, **PostgreSQL 16 (Flyway + pgvector)**, **Redis 7**, **Apache Kafka (KRaft)**, **Python FastAPI + LangGraph + LangSmith**, and **Next.js 16 (React 19)**.

---

## Problem Statement

Modern digital banking backends must solve three critical distributed systems challenges simultaneously:
1. **Zero-Drift Financial Integrity:** Prevent race conditions, deadlocks, partial writes, and silent ledger mutations during concurrent fund transfers.
2. **Real-Time Risk & Event Reliability:** Intercept high-velocity fraudulent transfers before settlement and guarantee reliable Kafka event delivery without dual-write data loss.
3. **Grounded, Customer-Isolated AI Assistance:** Answer customer queries about policies, transactions, spending insights, fraud alerts, and loan EMIs without hallucinating rules or leaking another user's financial data.

---

## Key Features

- **Double-Entry Accounting Ledger:** Strict `Sum(Debit) == Sum(Credit)` validation, `BigDecimal(19,4)` precision, ascending-ID `PESSIMISTIC_WRITE` locking (zero deadlocks), idempotency keys, compensating reversals, and PostgreSQL `BEFORE UPDATE OR DELETE` immutability triggers.
- **Enterprise Auth & Session Security:** RS256 asymmetric JWT access tokens, family-based Refresh Token Rotation with theft detection, OTP/MFA with recovery codes, Redis rate limiting, RBAC (`CUSTOMER`, `CHECKER`, `MANAGER`, `ADMIN`), and account ownership verification.
- **Loan Origination & Maker-Checker Workflow:** Customer application & KYC document upload (Cloudinary/local), Checker verification, Manager underwriting & vault disbursement, reducing-balance EMI calculator, and installment repayment tracking.
- **Real-Time Fraud Detection Engine:** Pre-settlement risk evaluation on withdrawals/transfers combining DB-configured rules and Redis `ZSET` sliding-window velocity checks with fail-safe degraded fallback.
- **Transactional Outbox & Kafka Streaming:** Atomic PostgreSQL outbox event persistence (`Propagation.MANDATORY`), scheduled Kafka publishing, exponential backoff retries, Dead Letter Topic (`.DLT`), and durable `ProcessedEvent` consumer idempotency.
- **5-Agent LangGraph AI Banking Assistant:** Supervisor routing across **Banking Knowledge (RAG)**, **Financial Insights**, **Transaction Explanation**, **Fraud Explanation**, and **Loan Assistant** agents with LangSmith tracing, LangChain tools, pgvector semantic search, and Spring-verified identity isolation.
- **Bank Reconciliation Engine & Observability:** CSV/Excel 4-way automated statement matching, Micrometer Prometheus metrics, Alertmanager rules, Grafana dashboard, and MDC `X-Correlation-ID` tracing.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Backend Core** | Java 21 (Virtual Threads), Spring Boot 3.4.3, Spring Security, Spring Data JPA, Hibernate, HikariCP |
| **Database & Migrations** | PostgreSQL 16 (`pgvector/pgvector:pg16`), Flyway (`V1` baseline, `V2` DB triggers, `V3` schema sync) |
| **Caching & Messaging** | Redis 7 Alpine (`ZSET` sliding windows), Apache Kafka (KRaft), Transactional Outbox Pattern |
| **AI & Multi-Agent** | Python 3.12+/3.14, FastAPI, LangChain (`@tool`), LangGraph Supervisor (`MemorySaver`), LangSmith (`@traceable`), pgvector, Groq / xAI Grok / OpenAI |
| **Frontend** | Next.js 16.4.5 (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS 4 |
| **DevOps & Monitoring** | Docker, Docker Compose, GitHub Actions CI, Prometheus v2.50.1, Grafana 10.3.3 |

---

## System Architecture

```
┌────────────────────────────────────────────────────────────────────────────┐
│             Next.js 16 Frontend (Vercel / Docker Port 3000)                │
│     Public • Customer Portal • Checker • Manager • Admin • AI Chat UI      │
└───────────────────────────────┬──────────────────────────┬─────────────────┘
                                │ HTTPS (RS256 JWT Bearer) │ Public RAG Only
                                ▼                          ▼
┌───────────────────────────────────────────┐  ┌─────────────────────────────┐
│ Spring Boot 3.4.3 Modular Monolith (8080) │  │ FastAPI AI Service (8000)   │
│ • 19 Controllers, 30 Services, 30 Repos   ├─►│ • LangGraph Supervisor      │
│ • RS256 JWT + RTR + MFA + Rate Limiting   │  │ • 5 Specialist Agents       │
│ • Double-Entry Ledger + Fraud Interceptor │◄─┤ • LangChain Tools + RAG     │
│ • Unified TransactionalOutboxService      │  │ • LangSmith Tracing         │
└──────┬───────────────────────┬────────────┘  └──────────────┬──────────────┘
       │                       │                              │
       ▼                       ▼                              ▼
┌──────────────┐       ┌───────────────┐              ┌──────────────┐
│ PostgreSQL 16│       │ Redis 7       │              │ pgvector     │
│ Flyway + DB  │       │ Velocity &    │              │ Vector Store │
│ Triggers     │       │ Rate Limiting │              │ (+ In-Mem)   │
└──────┬───────┘       └───────────────┘              └──────────────┘
       │
       ▼ Scheduled Outbox Poller -> Apache Kafka (KRaft + Backoff Retries + .DLT)
```

---

## Banking Workflows

### Core Transfer & Double-Entry Flow
```
Transfer Request (Idempotency-Key)
  ├─► 1. Auth + Customer Ownership Check
  ├─► 2. Pre-Settlement Fraud Check (DB Rules + Redis ZSET Velocity)
  │        └─ Score >= 81 (BLOCK) ──► Abort 403 + FraudAlert + Outbox Event
  ├─► 3. Acquire PESSIMISTIC_WRITE Locks in Ascending Account ID Order
  ├─► 4. Validate Sufficient Balance + Sum(Debit) == Sum(Credit)
  └─► 5. Save LedgerTransaction + Immutable LedgerEntries (V2 Trigger Protected)
```

### Maker-Checker-Manager Loan Lifecycle
```
Customer Applies & Uploads KYC ─► Checker Verifies Docs & Forwards ─► Manager Approves & Disburses from BankVault ─► Monthly EMI Schedule & Repayments
```

---

## AI Multi-Agent Architecture

```
Customer Query ─► Spring Boot /api/ai/chat (Verifies JWT, Injects X-Authenticated-User + Service Token)
                        │
                        ▼
               LangGraph Supervisor (Intent Classification + Guardrails + LangSmith Trace)
                 ├──► Banking Knowledge Agent      (RAG + pgvector + Citations)
                 ├──► Financial Insights Agent     (Live Balances, Inflow/Outflow)
                 ├──► Transaction Explanation Agent (Ownership-Verified Ledger Splits)
                 ├──► Fraud Explanation Agent      (Read-Only Risk Score Advisory)
                 └──► Loan Assistant Agent         (Deterministic Reducing-Balance EMI)
```

---

## Database Overview

- **32 JPA `@Entity` Tables** & **25 Domain Enums** versioned via **Flyway** (`ddl-auto: validate`):
  - **Identity & Sessions:** `app_users`, `refresh_tokens`, `user_sessions`
  - **Customer & Accounts:** `customers`, `kyc_documents`, `bank_accounts`, `ledger_accounts`, `account_balances`
  - **Immutable Ledger:** `ledger_transactions`, `ledger_entries` *(protected by `trg_ledger_entries_immutable`)*, `transaction_reversals`
  - **Loans & Vault:** `loan_applications`, `loan_documents`, `loan_audit_logs`, `loan_repayments`, `bank_vaults`, `vault_transactions`
  - **Fraud, Reconciliation & Events:** `fraud_rules`, `fraud_assessments`, `fraud_alerts`, `fraud_investigations`, `bank_statements`, `bank_statement_items`, `reconciliation_batches`, `reconciliation_discrepancies`, `outbox_events`, `processed_events`, `notifications`
  - **AI Vector Store:** `policy_documents`, `policy_chunks` (`pgvector`)

See [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) for full details.

---

## Documentation & API Reference

- **Swagger / OpenAPI UI (when running):** `http://localhost:8080/swagger-ui.html` | FastAPI Docs: `http://localhost:8000/docs`
- [System Design & Core Architecture](docs/SYSTEM_DESIGN.md)
- [REST API Reference (Spring Boot + FastAPI)](docs/API_DOCUMENTATION.md)
- [Database Design & Flyway Migrations](docs/DATABASE_DESIGN.md)
- [Multi-Agent AI, RAG & LangSmith Architecture](docs/AI_ARCHITECTURE.md)
- [Local, Docker & Cloud Setup Guide](docs/SETUP_GUIDE.md)
- [SDE-1 Interview Preparation Guide](docs/INTERVIEW_PREPARATION_GUIDE.md)

---

## Setup & Installation

### 1. Configure Environment Variables
Copy `.env.example` to `.env` and set your local or cloud values (never commit `.env`):
```bash
cp .env.example .env
```

### 2. Full-Stack Run with Docker Compose (Recommended)
```bash
docker compose up --build -d
```
Starts **PostgreSQL 16 (pgvector)** (`5432`), **Redis 7** (`6379`), **Kafka KRaft** (`9092`), **Spring Boot Core** (`8080`), **FastAPI AI** (`8000`), **Next.js Frontend** (`3000`), **Prometheus** (`9090`), and **Grafana** (`3001`).

### 3. Run Services Individually (Local Dev)
```bash
# Backend (Spring Boot)
./mvnw spring-boot:run

# AI Service (FastAPI)
cd ai-service && uvicorn app.main:app --reload --port 8000

# Frontend (Next.js)
npm --prefix frontend install && npm --prefix frontend run dev
```

---

## Testing Instructions

```bash
# 1. Java Backend Unit & Integration Tests (244 tests)
./mvnw clean test

# 2. Python AI Multi-Agent, RAG & Guardrail Tests (58 tests)
pytest ai-service/tests -v

# 3. Next.js Production Build & Typecheck (23 routes)
npm --prefix frontend run build
```

---

## Frontend UI Portals (Screenshots Section)

Once running at `http://localhost:3000`, capture and add screenshots in `docs/screenshots/` for:
- **Customer Dashboard (`/customer/dashboard`)** — Operative accounts, P2P transfers, and transaction ledger
- **Multi-Agent AI Assistant (`/customer/ai-assistant`)** — Interactive 5-agent banking chat with policy citations
- **Checker & Manager Loan Queues (`/checker/dashboard`, `/manager/dashboard`)** — Dual-control KYC verification, approval & vault disbursement
- **Admin Fraud & Reconciliation Portals (`/admin/fraud`, `/admin/reconciliation`, `/admin/events`)** — Risk simulator, 4-way CSV/XLSX matching, and Kafka outbox monitor

---

## Future Improvements

- Replace LangGraph `MemorySaver` with `AsyncPostgresSaver` for durable cross-restart multi-turn AI chat memory.
- Stream PostgreSQL WAL directly to Kafka via Debezium CDC for zero-polling transactional outbox latency.
- Migrate Next.js access/refresh tokens to encrypted `HttpOnly` cookies.
- Add Spring Batch End-of-Day (EOD) automated trial balance reconciliation and interest accrual jobs.
