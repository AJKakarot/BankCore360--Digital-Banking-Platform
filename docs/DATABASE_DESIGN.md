# BankCore360 — Database Design & Flyway Schema

## 1. Schema Management & Migration Strategy

- **Engine:** PostgreSQL 16 (`pgvector/pgvector:pg16` for vector embeddings + relational core)
- **Hibernate Setting:** `spring.jpa.hibernate.ddl-auto: validate` and `spring.jpa.open-in-view: false`
- **Connection Pool:** HikariCP (`BankCore360HikariPool`, `maximum-pool-size: 20`, `minimum-idle: 5`, `leak-detection-threshold: 60000ms`)
- **Flyway Versioned Migrations (`src/main/resources/db/migration/`):**
  1. `V1__baseline_schema.sql` — Baseline schema with foreign keys, `NUMERIC(19,4)` / `NUMERIC(15,2)` financial precision, unique constraints, and composite indexes.
  2. `V2__ledger_immutability_trigger.sql` — Installs PL/pgSQL functions & triggers (`trg_ledger_entries_immutable`, `trg_transaction_reversals_immutable`) blocking any `UPDATE` or `DELETE` on posted ledger records.
  3. `V3__fix_outbox_and_mfa.sql` — Ensures idempotent addition of MFA columns on `app_users` and unified `outbox_events` columns/indexes for existing cloud databases.

---

## 2. Core Entity-Relationship Overview

```
app_users ──1:N── refresh_tokens / user_sessions
customers ──1:N── kyc_documents / bank_accounts / ledger_accounts / loan_applications
ledger_accounts ──1:1── account_balances (PESSIMISTIC_WRITE locked during transfers)
ledger_transactions ──1:N── ledger_entries (immutable; N:1 ledger_accounts)
transaction_reversals ──(1:1 original_txn, 1:1 reversal_txn)── ledger_transactions
loan_applications ──1:N── loan_documents / loan_repayments
fraud_assessments ──1:N── fraud_alerts ──1:1── fraud_investigations
bank_statements ──1:N── bank_statement_items / reconciliation_batches ──1:N── reconciliation_discrepancies
policy_documents ──1:N── policy_chunks (384-dim pgvector + JSON fallback)
```

---

## 3. Complete Table Catalog (32 Spring Boot Entities + 2 AI Tables)

| Domain | Tables | Key Constraints & Indexes |
|---|---|---|
| **Auth & Sessions** | `app_users`, `refresh_tokens`, `user_sessions` | Unique `username`, SHA-256 `token_hash` & `session_token_hash`, `idx_refresh_token_family`, `idx_sessions_user_active` |
| **Customer & KYC** | `customers`, `kyc_documents`, `kyc_audit_logs`, `kyc_document_audit_logs` | Unique `customers.email`, `idx_customer_kyc_status`, `idx_kyc_doc_customer` |
| **Bank Accounts** | `bank_accounts`, `account_audit_logs` | Unique `account_number`, `balance NUMERIC(19,4)`, `idx_accounts_customer` |
| **Double-Entry Ledger** | `ledger_accounts`, `ledger_transactions`, `ledger_entries`, `account_balances`, `transaction_reversals` | Unique `idempotency_key`, unique `original_transaction_id` on `transaction_reversals`, `account_balances.version` + pessimistic locking, **V2 DB Immutability Triggers** |
| **Treasury Vault** | `bank_vaults`, `vault_transactions` | Optimistic `@Version` on `bank_vaults`, unique `vault_transactions.idempotency_key` |
| **Loans** | `loan_applications`, `loan_documents`, `loan_audit_logs`, `loan_repayments` | `idx_loan_app_ref`, `idx_loan_customer`, `idx_loan_status`, `idx_loan_repayment_app` |
| **Fraud & Risk** | `fraud_rules`, `fraud_assessments`, `fraud_alerts`, `fraud_investigations` | Unique `rule_code`, `assessment_reference`, `alert_reference`, `alert_id` |
| **Reconciliation** | `bank_statements`, `bank_statement_items`, `reconciliation_batches`, `reconciliation_discrepancies` | Unique `file_hash_sha256` (idempotent uploads), `idx_statement_item_status`, `idx_recon_disc_status` |
| **Messaging & Notices** | `outbox_events`, `processed_events`, `notifications` | `idx_outbox_status_created`, `idx_outbox_aggregate`, unique `(event_id, consumer_group)`, `idx_notifications_unread` |
| **AI Knowledge Base** | `policy_documents`, `policy_chunks` | Managed by SQLAlchemy (`ai-service/models.py`); `embedding_vector Vector(384)` + `embedding_json` |

---

## 4. Database Immutability Trigger (`V2__ledger_immutability_trigger.sql`)

```sql
CREATE TRIGGER trg_ledger_entries_immutable
BEFORE UPDATE OR DELETE ON ledger_entries
FOR EACH ROW
EXECUTE FUNCTION prevent_ledger_entry_mutation();
```
Any attempt to modify or delete a posted row in `ledger_entries` or `transaction_reversals`—even directly via `psql` bypassing Hibernate—raises a PostgreSQL exception and aborts the transaction.
