# BankCore360 — REST API Documentation

**Interactive Docs (when running locally):**
- Spring Boot Swagger UI: `http://localhost:8080/swagger-ui.html` (OpenAPI spec at `/v3/api-docs`)
- FastAPI AI Swagger UI: `http://localhost:8000/docs`

All protected Spring Boot endpoints accept `Authorization: Bearer <RS256_JWT>` (issued by `/api/auth/login` or `/api/auth/refresh`).

---

## 1. Authentication & Sessions (`/api/auth`)

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register new customer (`ROLE_CUSTOMER`) & profile (`KycStatus.PENDING`) |
| `POST` | `/api/auth/login` | Public (5/min limit) | Authenticate credentials; returns RSA JWT + Refresh Token (or MFA ticket) |
| `POST` | `/api/auth/mfa/verify` | Public (3/5min limit) | Verify 6-digit OTP or single-use recovery code |
| `POST` | `/api/auth/mfa/enroll` | Authenticated | Enable MFA and return 8 cryptographic recovery codes |
| `POST` | `/api/auth/refresh` | Public | Rotate refresh token and issue new access token (reuse theft detection) |
| `POST` | `/api/auth/logout` | Public / Auth | Revoke refresh token and deactivate active sessions |
| `GET` | `/api/auth/sessions` | Authenticated | List user's active device sessions |
| `DELETE` | `/api/auth/sessions/{id}` | Authenticated | Revoke specific device session |
| `POST` | `/api/auth/sessions/revoke-all` | Authenticated | Revoke all active sessions & refresh tokens |

---

## 2. Customer, Accounts & KYC (`/api/customers`, `/api/accounts`, `/api/kyc`)

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/customers` | Authenticated | Create customer profile |
| `GET` | `/api/customers` | Staff | List customers |
| `PATCH` | `/api/customers/{id}/kyc` | `CHECKER`, `ADMIN` | Update customer KYC status |
| `GET` | `/api/customers/{id}/kyc/audit` | Staff | Customer KYC audit trail |
| `POST` | `/api/customers/{customerId}/documents` | `CUSTOMER`, `ADMIN` | Upload KYC document (`multipart/form-data`) |
| `GET` | `/api/customers/{customerId}/documents` | Owner / Staff | List customer KYC documents |
| `GET` | `/api/kyc/documents/pending` | `CHECKER`, `ADMIN` | Pending KYC review queue |
| `PATCH` | `/api/kyc/documents/{documentId}/verify` | `CHECKER`, `ADMIN` | Verify or reject KYC document |
| `POST` | `/api/accounts` | `CUSTOMER` | Create Savings/Current account (KYC-gated status) |
| `GET` | `/api/accounts/my-accounts` | `CUSTOMER` | Get authenticated customer's bank accounts |
| `GET` | `/api/accounts/my-transactions` | `CUSTOMER` | List customer's vault transactions |
| `GET` | `/api/accounts/{accountNumber}` | Owner / Staff | Get account details (ownership validated) |
| `PATCH` | `/api/accounts/{accountNumber}/activate` | `MANAGER`, `ADMIN` | Activate verified account and provision ledger account |

---

## 3. Double-Entry Ledger (`/api/ledger`)

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/ledger/accounts` | `MANAGER`, `ADMIN` | Create Chart-of-Accounts ledger account |
| `GET` | `/api/ledger/accounts` | `MANAGER`, `ADMIN` | List ledger accounts (paginated) |
| `GET` | `/api/ledger/accounts/{id}` | Owner / Staff | Get ledger account & balance |
| `POST` | `/api/ledger/deposit` | Owner / `MANAGER`, `ADMIN` | Idempotent balanced deposit (`Debit Vault`, `Credit Account`) |
| `POST` | `/api/ledger/withdraw` | Owner / `MANAGER`, `ADMIN` | Pre-settlement fraud check + idempotent withdrawal |
| `POST` | `/api/ledger/transfer` | Owner / `MANAGER`, `ADMIN` | Pre-settlement fraud check + deadlock-free P2P transfer |
| `GET` | `/api/ledger/accounts/{id}/entries` | Owner / Staff | Paginated immutable ledger entries |
| `GET` | `/api/ledger/transactions/{id}` | Owner / Staff | Fetch transaction with balanced debit/credit entries |
| `POST` | `/api/ledger/transactions/{id}/reverse` | `MANAGER`, `ADMIN` | Post compensating reversal without mutating posted entries |

---

## 4. Loan Lifecycle (`/api/loans`, `/api/checker`, `/api/manager`, `/api/admin/loans`)

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/loans/calculator` | Public | Calculate reducing-balance EMI & 50% FOIR eligibility |
| `POST` | `/api/loans/apply` | `CUSTOMER`, `ADMIN` | Submit new loan application |
| `GET` | `/api/loans/my-applications` | `CUSTOMER`, `ADMIN` | List authenticated customer's applications |
| `GET` | `/api/loans/{ref}` | Owner / Staff | Get application details |
| `POST` | `/api/loans/{ref}/documents` | `CUSTOMER`, `ADMIN` | Upload loan proof (`multipart/form-data`) |
| `GET` | `/api/loans/{ref}/documents` | Owner / Staff | List application documents |
| `GET` | `/api/loans/{ref}/documents/{docId}/download` | Owner / Staff | Download loan document |
| `GET` | `/api/loans/my-repayments` | `CUSTOMER` | View upcoming/overdue/paid EMI installments |
| `POST` | `/api/loans/repayments/{repaymentId}/pay` | `CUSTOMER` | Pay EMI installment |
| `GET` | `/api/loans/{ref}/repayments` | Owner / Staff | View loan amortization schedule |
| `POST` | `/api/loans/{ref}/disburse` | `MANAGER`, `ADMIN` | Disburse approved loan (restricted from customers) |
| `GET` | `/api/checker/loans/pending` | `CHECKER`, `ADMIN` | Checker verification queue |
| `PATCH` | `/api/checker/documents/{docId}/verify` | `CHECKER`, `ADMIN` | Verify loan document |
| `PATCH` | `/api/checker/documents/{docId}/reject` | `CHECKER`, `ADMIN` | Reject loan document |
| `POST` | `/api/checker/loans/{id}/forward` | `CHECKER`, `ADMIN` | Forward verified loan to Manager |
| `GET` | `/api/manager/loans/pending` | `MANAGER`, `ADMIN` | Manager credit approval queue |
| `PATCH` | `/api/manager/loans/{id}/approve` | `MANAGER`, `ADMIN` | Sanction loan terms |
| `PATCH` | `/api/manager/loans/{id}/reject` | `MANAGER`, `ADMIN` | Reject loan application |
| `POST` | `/api/manager/loans/{id}/disburse` | `MANAGER`, `ADMIN` | Atomic disbursement from `BankVault` |
| `GET` | `/api/admin/loans/analytics` | `ADMIN` | Loan portfolio analytics |
| `GET` | `/api/admin/loans/audit-logs` | `ADMIN` | Immutable loan workflow audit logs |

---

## 5. Fraud, Vault, Reconciliation & Admin (`/api/fraud`, `/api/admin/*`, `/api/reconciliation`)

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/fraud/evaluate` | Authenticated | Evaluate transaction risk score (0–100) & rules |
| `GET` | `/api/fraud/alerts` | `CHECKER`, `MANAGER`, `ADMIN` | Paginated fraud alerts |
| `GET` | `/api/fraud/alerts/{id}` | `CHECKER`, `MANAGER`, `ADMIN` | Alert investigation history |
| `PATCH` | `/api/fraud/alerts/{id}/status` | `CHECKER`, `MANAGER`, `ADMIN` | Update alert investigation status & notes |
| `GET` | `/api/fraud/accounts/{id}/risk-profile` | Staff | Aggregated account risk profile |
| `GET` | `/api/admin/vault` | `ADMIN` | Bank vault liquidity & capital status |
| `POST` | `/api/admin/vault/inject` | `ADMIN` | Inject treasury capital into vault |
| `POST` | `/api/reconciliation/upload` | `ADMIN`, `CHECKER` | Upload CSV/XLSX bank statement (SHA-256 idempotent) |
| `POST` | `/api/reconciliation/batches/{statementId}/execute` | `ADMIN`, `CHECKER` | Run 4-way automated statement matching |
| `GET` | `/api/reconciliation/statements` | `ADMIN`, `CHECKER` | List uploaded statements |
| `GET` | `/api/reconciliation/batches/{id}/report` | `ADMIN`, `CHECKER` | Detailed reconciliation batch report |
| `GET` | `/api/reconciliation/discrepancies` | `ADMIN`, `CHECKER` | List reconciliation discrepancies |
| `PATCH` | `/api/reconciliation/discrepancies/{id}/status` | `ADMIN`, `CHECKER` | Resolve discrepancy with audit notes |
| `GET` | `/api/admin/events` | `ADMIN` | Inspect unified `outbox_events` & `processed_events` |
| `GET/POST/PUT` | `/api/admin/users`, `/api/admin/users/{id}/role` | `ADMIN` | User provisioning & RBAC role updates |
| `GET/PATCH` | `/api/notifications`, `/unread-count`, `/{id}/read`, `/read-all` | Authenticated | User notification inbox |

---

## 6. AI Proxy, Internal Banking Tools & FastAPI AI Service

### Spring Boot AI Proxy & Internal Service APIs
- `POST /api/ai/chat`: Proxies authenticated user queries to FastAPI `/api/ai/assistant/chat` injecting verified `X-Authenticated-User` and `X-Internal-Service-Token`. Anonymous callers receive general policy RAG without personal data.
- `GET /api/ai/explain-emi`, `POST /api/ai/analyze-document`
- `GET /api/internal/customer/accounts`, `/spending-summary`, `/transactions`, `/transactions/{refOrId}`, `/fraud-metadata`, `GET /api/internal/loans/products` *(Requires valid `X-Internal-Service-Token` + `X-Authenticated-User`)*.

### FastAPI AI Service (`Port 8000`)
- `GET /`, `GET /api/ai/health` — Service & active agent status
- `POST /api/ai/chat`, `POST /api/ai/assistant/chat` — LangGraph Multi-Agent Supervisor (requires `X-Internal-Service-Token` if customer identity is supplied)
- `POST /ask` — Policy RAG workflow (`app/graph.py`)
- `POST /api/ai/loan/eligibility-explanation` — Deterministic FOIR + EMI calculation
- `POST /api/ai/documents/extract` — Document text extraction & pattern validation
- `POST /api/ai/admin/policies/upload`, `GET /api/ai/admin/policies/{doc_id}`, `PATCH .../deactivate`, `PATCH .../publish`, `DELETE .../{doc_id}`
