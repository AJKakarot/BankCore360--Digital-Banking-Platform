# BankCore360 — System Design & Architecture

## 1. Architectural Style: Modular Monolith + AI Sidecar

BankCore360 core banking runs as a **Java 21 / Spring Boot 3.4.3 Modular Monolith** rather than fragmented microservices. All financial ledger writes, vault liquidity updates, loan state transitions, fraud assessments, and outbox events execute within a single local ACID database boundary in PostgreSQL—eliminating two-phase commit (2PC) overhead.

Specialized **LangGraph Multi-Agent AI workflows** run in an isolated **Python FastAPI microservice (`ai-service/`)** communicating with Spring Boot over authenticated service-to-service HTTP APIs (`/api/internal/**`).

---

## 2. Double-Entry Accounting & Ledger Integrity

### Fundamental Accounting Invariants
- **Precision:** All monetary amounts use `BigDecimal` (`NUMERIC(19,4)`), eliminating binary floating-point drift.
- **Zero-Sum Equation:** Every `LedgerTransaction` persists balanced `LedgerEntry` splits where `Sum(Debit) == Sum(Credit)`, enforced by `LedgerService.validateBalancedTransaction()`.
- **Normal Balance Formula (`LedgerService.applyEntryToBalance()`):**
  - `ASSET` & `EXPENSE` accounts: **Debit increases**, **Credit decreases** (e.g., Central Bank Vault).
  - `LIABILITY`, `EQUITY` & `REVENUE` accounts: **Credit increases**, **Debit decreases** (e.g., Customer Savings Accounts).

### Deadlock-Free Concurrency Control
Concurrent transfers between Account A and Account B can cause circular-wait deadlocks if locks are acquired arbitrarily. `LedgerService.transfer()` eliminates this by sorting `AccountBalance` primary keys and acquiring `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`) strictly on `min(srcId, destId)` first, followed by `max(srcId, destId)`.

### Database-Level Immutability & Reversals
- `LedgerEntry` columns are marked `updatable = false` in JPA.
- Flyway [`V2__ledger_immutability_trigger.sql`](../src/main/resources/db/migration/V2__ledger_immutability_trigger.sql) attaches PostgreSQL `BEFORE UPDATE OR DELETE` triggers (`trg_ledger_entries_immutable`, `trg_transaction_reversals_immutable`) to block direct SQL edits or deletions at the database engine level.
- Errors are corrected exclusively via compensating `REVERSAL` transactions (`TransactionReversal`), guarded against duplicate reversals.

---

## 3. Authentication, Authorization & API Security

- **Asymmetric RSA-256 JWT (`JwtTokenProvider` + `JwtAuthenticationFilter`):** Issues 15-minute access tokens signed with a 2048-bit RSA keypair and validates incoming `Bearer` headers statelessly.
- **Refresh Token Rotation & Theft Detection (`TokenRotationService`):** Refresh tokens (7-day validity) are stored as SHA-256 hashes tied to a `tokenFamily`. Replaying an already-revoked refresh token revokes the entire token family immediately.
- **MFA & Session Governance (`MfaService` + `SessionManagementService`):** Supports OTP verification tickets, 8 single-use BCrypt recovery codes, device IP/OS/browser tracking, and remote session revocation.
- **RBAC + Ownership Guardrails:**
  - Role guards (`CUSTOMER`, `CHECKER`, `MANAGER`, `ADMIN`) enforce Maker-Checker-Manager segregation of duties (`POST /api/loans/{ref}/disburse` restricted to `MANAGER`/`ADMIN`).
  - `LedgerController` + `LedgerService.verifyAccountOwnership()` enforce customer ownership on account balance/entry lookups, deposits, withdrawals, and transfers.
- **Distributed Rate Limiting (`RateLimitingFilter`):** Redis-backed rate limits on `/api/auth/login` (5/min), `/api/auth/mfa/**` (3/5min), and `/api/ledger/transfer` + `/withdraw` (30/min), returning HTTP `429` with `X-RateLimit-*` and `Retry-After` headers.

---

## 4. Real-Time Fraud Detection Engine

`FraudDetectionService` acts as a **pre-settlement interceptor** wired directly into `LedgerService.transfer()` and `withdraw()` before pessimistic locks are acquired:
1. Evaluates active database rules (`fraud_rules`: `AMOUNT_THRESHOLD`, `VELOCITY`, `RAPID_SUCCESSION`, `PATTERN_ANOMALY`).
2. Queries `RedisVelocityService` sliding-window counters stored in Redis Sorted Sets (`ZSET` key `fraud:velocity:ts:{account}`).
3. **Fail-Safe Degraded Mode:** If Redis is unreachable, `RedisVelocityService` falls back to a bounded in-memory `ConcurrentLinkedQueue` and applies a conservative `+35` risk hold for amounts &ge; ₹50,000.
4. **Risk Scoring (0–100):**
   - `0–30` (`LOW`): `ALLOW`
   - `31–60` (`MEDIUM`): `ALLOW` with telemetry
   - `61–80` (`HIGH`): `MANUAL_REVIEW` + creates `FraudAlert` + dispatches outbox alert
   - `81–100` (`CRITICAL`): `BLOCK` + aborts transaction via `FraudulentTransactionException` (HTTP `403`)

---

## 5. Unified Transactional Outbox & Kafka Streaming

To eliminate the **dual-write problem** between PostgreSQL and Kafka:
- `TransactionalOutboxService.saveEvent()` executes with `Propagation.MANDATORY`, guaranteeing that business changes (Fraud alerts, Loan lifecycle events) and `outbox_events` inserts commit or roll back atomically together.
- A `@Scheduled` publisher polls `PENDING` outbox rows (every 3s) and publishes to Kafka topics (`bankcore360.transactions.*`, `bankcore360.fraud.alerts`, `loan-events`, `kyc-events`, `approval-events`, `repayment-events`) with up to 5 retries.
- `KafkaConfig` configures `DefaultErrorHandler` with `ExponentialBackOffWithMaxRetries(3)` (1s initial, 2x multiplier, 10s max) routing poison-pill messages to `DeadLetterPublishingRecoverer` (`.DLT`).
- `FraudEventConsumer` guarantees durable idempotent processing via `ProcessedEventRepository`.

---

## 6. Loan Management, Reconciliation & Observability

- **Loan Origination & Vault Treasury:** Customer applies (`LoanEligibilityService` evaluates 50% max FOIR and reducing-balance EMI) &rarr; Checker verifies docs &rarr; Manager approves &amp; `BankVaultService` disburses atomically (`@Version` optimistic lock) &rarr; `LoanRepayment` amortization schedule tracks EMIs and overdue penalties.
- **Bank Reconciliation Engine (`ReconciliationEngineService`):** Parses CSV/XLSX statements (`StatementParserService`), enforces SHA-256 upload idempotency, runs 4-way automated matching (Reference, Amount, Direction, Date window), and logs discrepancies without ever mutating posted ledger entries.
- **Observability & Retention:** `CorrelationIdFilter` propagates `X-Correlation-ID` into SLF4J MDC; `FintechMetricsService` exports counters/histograms to `/actuator/prometheus` with alerting rules (`docker/prometheus/alerting_rules.yml`) and Grafana dashboards (`docker/grafana/`). `AuditLogRetentionService` prunes aged inactive sessions/processed-event markers while permanently preserving financial ledger records.
