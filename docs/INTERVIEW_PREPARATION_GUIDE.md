# BankCore360 — SDE-1 Backend & AI Interview Preparation Guide

Focused study reference tied directly to the implemented code in **BankCore360**.

---

## 1. 60-Second Project Pitch

> "BankCore360 is a Modular Monolith digital banking platform built with Java 21 (Virtual Threads), Spring Boot 3.4, PostgreSQL 16, Redis, Apache Kafka, Next.js 16, and a Python FastAPI + LangGraph Multi-Agent AI Assistant.  
> For financial correctness, every fund transfer runs inside a PostgreSQL ACID transaction, passes a pre-settlement Redis velocity fraud check, acquires `PESSIMISTIC_WRITE` locks in ascending account ID order to eliminate deadlocks, enforces `Sum(Debit) == Sum(Credit)` with `BigDecimal`, and guarantees ledger immutability via PostgreSQL `BEFORE UPDATE OR DELETE` triggers.  
> Business events flow through a unified Transactional Outbox to Kafka with exponential backoff and a Dead Letter Topic, while authenticated AI requests proxy through Spring Boot to a 5-agent LangGraph Supervisor traced with LangSmith."

---

## 2. Core Banking & Database Concurrency

- **Double-Entry Ledger (`LedgerService.java`, `V2__ledger_immutability_trigger.sql`):**
  - `ASSET`/`EXPENSE`: Debit `+`, Credit `-`. `LIABILITY`/`EQUITY`/`REVENUE`: Credit `+`, Debit `-`.
  - Why `BigDecimal` (`NUMERIC(19,4)`)? Avoids binary floating-point rounding drift.
  - Why PostgreSQL trigger + JPA `updatable = false`? Prevents even direct SQL `UPDATE`/`DELETE` mutations; corrections post compensating `REVERSAL` transactions (`TransactionReversal`).
- **Deadlock-Free Transfers (`LedgerService.transfer()`):**
  - Locks `AccountBalance` (`SELECT ... FOR UPDATE`) strictly in ascending `min(srcId, destId)` &rarr; `max(srcId, destId)` order, breaking Coffman's circular-wait condition.
- **Idempotency:**
  - `LedgerTransaction.idempotencyKey` (unique constraint + pre-check) returns the already-posted transaction on retries instead of double-debiting.

---

## 3. Spring Security, JWT & RBAC

- **RS256 JWT (`JwtTokenProvider`, `JwtAuthenticationFilter`):** 15-min access tokens signed with 2048-bit RSA keys and verified statelessly on every request.
- **Refresh Token Rotation (`TokenRotationService`):** SHA-256 hashed 7-day tokens bound to a `tokenFamily`. Replaying a revoked token triggers theft detection and revokes the entire family.
- **Authorization & IDOR Prevention:** `@PreAuthorize` enforces role separation (`MANAGER`/`ADMIN` for `/disburse`), while `LedgerService.verifyAccountOwnership()` prevents customers from querying or transferring from other customers' accounts.
- **Distributed Rate Limiting (`RateLimitingFilter`):** Redis counters on login (5/min), MFA (3/5min), and transfers/withdrawals (30/min) returning HTTP `429`.

---

## 4. Loan Management & Maker-Checker Workflow

- `CustomerLoanService` &rarr; `CheckerLoanService` &rarr; `ManagerLoanService` + `BankVaultService`:
  - **Maker (Customer):** Applies &rarr; `LoanEligibilityService` evaluates reducing-balance EMI and 50% max FOIR.
  - **Checker:** Verifies/rejects KYC & income documents and forwards verified loans.
  - **Manager:** Approves/rejects and disburses atomically from `BankVault` (`@Version` optimistic lock), creating the `LoanRepayment` EMI schedule.

---

## 5. Redis Velocity Fraud, Transactional Outbox & Kafka

- **Pre-Settlement Fraud Engine (`FraudDetectionService`, `RedisVelocityService`):**
  - Triggered inside `LedgerService.transfer()` and `withdraw()` before locks.
  - Evaluates DB `fraud_rules` + Redis `ZSET` sliding-window counters; falls back to in-memory buffers + `+35` risk hold (&ge; ₹50,000) if Redis is unavailable. Critical score (&ge; 81) throws `FraudulentTransactionException`.
- **Dual-Write Solution (`TransactionalOutboxService`, `KafkaConfig`, `FraudEventConsumer`):**
  - `Propagation.MANDATORY` guarantees `outbox_events` saves commit/roll back atomically with business writes.
  - Poller dispatches to Kafka; `DefaultErrorHandler` applies `ExponentialBackOffWithMaxRetries(3)` &rarr; `.DLT`; `FraudEventConsumer` guarantees durable idempotency via `ProcessedEventRepository`.

---

## 6. Multi-Agent AI, LangGraph, RAG & LangSmith

- **Auth Proxy Pattern:** Frontend sends JWT to Spring Boot `/api/ai/chat`; Spring verifies identity and forwards `X-Authenticated-User` + `X-Internal-Service-Token` to FastAPI (`/api/ai/assistant/chat`), preventing customer impersonation.
- **LangGraph Supervisor (`app/multi_agent_graph.py`):** Routes to `BankingKnowledgeAgent` (RAG), `FinancialInsightsAgent`, `TransactionExplanationAgent`, `FraudExplanationAgent` (read-only), and `LoanAssistantAgent`.
- **RAG + pgvector (`rag_pipeline.py`, `database.py`):** Chunks PDF/TXT/MD, embeds into 384-dim vectors, searches PostgreSQL `pgvector` with `InMemoryVectorStore` fallback.
- **LangChain Tools & LangSmith (`app/tools.py`):** `@tool` banking tools + `@traceable` spans across endpoints, supervisor, all 5 agents, LLM calls, and groundedness `evaluator.py`.

---

## 7. Top 10 SDE-1 Technical Questions to Practice

1. *How does your transfer endpoint prevent deadlocks when two users transfer funds to each other simultaneously?*
2. *Why is JPA `@Column(updatable = false)` insufficient for financial ledger immutability?*
3. *Why use Flyway + `ddl-auto: validate` instead of `ddl-auto: update` in production?*
4. *How does the Transactional Outbox pattern eliminate the dual-write problem between PostgreSQL and Kafka?*
5. *How does Refresh Token Rotation detect token theft without storing plaintext tokens?*
6. *What happens to your fraud engine and rate limiter if Redis goes down mid-transaction?*
7. *Why does authenticated AI chat proxy through Spring Boot instead of hitting FastAPI directly from React?*
8. *How do you keep AI agents from fabricating loan rates or bypassing Maker-Checker approvals?*
9. *What does `spring.jpa.open-in-view: false` solve in Spring Boot + Hibernate?*
10. *When do Java 21 Virtual Threads (`spring.threads.virtual.enabled: true`) improve throughput vs platform threads?*
