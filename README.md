# BankCore360 — Digital Loan Management & AI Policy RAG Platform

**BankCore360** is a clean, cloud-ready **Digital Loan Approval Platform & AI Policy Assistant** built with **Java 21**, **Spring Boot 3.4.3**, **PostgreSQL 16 (Flyway + pgvector)**, **Python FastAPI + LangGraph**, and **Next.js 16 (React 19)**.

It focuses on two core workflows without unnecessary infrastructure bloat:
1. **Loan Origination & Approval (`Customer → Checker → Manager`)** with document uploads and real-time customer notifications.
2. **VectorDB-Style AI Policy Chatbot** where **Admins** add or upload banking policies and **Users/Customers** ask questions to get grounded answers with clickable context source chips.

---

## Key Features

- **Authentication & Role-Based Access Control:** Customer registration, login, BCrypt password hashing, and RS256 asymmetric JWT authentication for `CUSTOMER`, `CHECKER`, `MANAGER`, and `ADMIN` roles.
- **Loan Application & Document Upload:** Customers apply for Personal, Home, Education, or Business loans, preview reducing-balance EMIs, and upload supporting KYC/financial documents (`PAN`, `AADHAAR`, `INCOME_PROOF`, `BANK_STATEMENT`).
- **Maker-Checker-Manager Workflow + Notifications:**
  - **Customer (Maker):** Submits loan application + documents.
  - **Checker:** Reviews uploaded documents, marks them `VERIFIED` or `REJECTED`, and forwards verified applications to the Manager (notifies customer).
  - **Manager:** Approves (`"You Got Accepted! Loan Approved"`) or rejects the application and generates repayment schedules (notifies customer).
- **AI Policy RAG Chatbot (Admin Policy Store + Q&A):**
  - **Admin Policy Manager (`/admin/policies`):** Paste policy text directly or upload `.pdf` / `.txt` / `.md` files → chunked, embedded, and indexed into `pgvector` (with automatic in-memory vector fallback).
  - **User AI Chatbot (`/customer/ai-assistant` & `/ai-assistant`):** Semantic vector retrieval + LangGraph RAG pipeline + Grok/Groq/OpenAI LLM (with grounded offline fallback) and clickable **Retrieved Context Chips** showing similarity scores and chunk excerpts.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Backend API** | Java 21, Spring Boot 3.4.3, Spring Security (RS256 JWT), Spring Data JPA, Hibernate, Flyway |
| **Database & Vectors** | PostgreSQL 16 (`pgvector/pgvector:pg16` for core loan tables + policy embeddings) |
| **AI Policy Service** | Python 3.12+/3.14, FastAPI, LangGraph, LangChain, LangSmith (`@traceable`), Groq / xAI Grok / OpenAI |
| **Frontend** | Next.js 16.4.5 (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS 4 |
| **Deployment** | Docker Compose (`postgres`, `app`, `ai-service`, `frontend`), Render (Backend & AI), Vercel (Frontend) |

---

## System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│             Next.js 16 Frontend (Vercel / Docker Port 3000)             │
│   Customer Portal • Checker Queue • Manager Queue • Admin • AI Chatbot  │
└───────────────────────────────┬──────────────────────────┬──────────────┘
                                │ HTTPS (RS256 JWT)        │ Policy RAG
                                ▼                          ▼
┌───────────────────────────────────────────┐  ┌──────────────────────────┐
│     Spring Boot 3.4.3 Backend (8080)      │  │ FastAPI AI Service (8000)│
│ • Auth & RBAC (Customer/Checker/Manager)  ├─►│ • Admin Policy Ingestion │
│ • Loan Apply + Document Upload/Download   │  │   (Text Paste + PDF/TXT) │
│ • Checker Verify & Manager Approve        │  │ • Vector Search (pgvec)  │
│ • Customer In-App Notifications           │  │ • LangGraph Policy RAG   │
└───────────────────┬───────────────────────┘  └────────────┬─────────────┘
                    │                                       │
                    └───────────────► PostgreSQL 16 ◄───────┘
                                  (Core Tables + pgvector)
```

---

## Core Workflows

### 1. Loan Lifecycle & Notifications
```text
Customer Applies + Uploads Documents (SUBMITTED)
  │
  ▼
Checker Reviews & Verifies Documents (DOCUMENTS_VERIFIED -> PENDING_MANAGER_APPROVAL)
  └─► Customer Notification: "Document Verified" / "Documents Verified — Forwarded to Manager"
  │
  ▼
Manager Approves or Rejects (APPROVED / DISBURSED / REJECTED)
  └─► Customer Notification: "You Got Accepted! Loan Approved" (or Rejection Reason)
```

### 2. AI Policy Chatbot Flow
```text
Admin adds policy (Paste Text or Upload PDF/TXT) ─► Chunked & Embedded ─► pgvector / Memory Vector Store
                                                                                  │
User asks question ─► Embed Query ─► Top-K Vector Search ─► Grounded LLM Answer + Source Context Chips
```

---

## Setup & Installation

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your values (never commit `.env`):
```bash
cp .env.example .env
```

Key variables:
- **PostgreSQL:** `DB_URL` / `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`
- **AI Service:** `AI_SERVICE_URL`, `DATABASE_URL`, `USE_PGVECTOR=true`, `GROQ_API_KEY` (or `XAI_API_KEY` / `OPENAI_API_KEY`)
- **Frontend:** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_AI_URL`

### 2. Run Everything with Docker Compose
```bash
docker compose up --build -d
```
Starts **PostgreSQL + pgvector** (`5432`), **Spring Boot Backend** (`8080`), **FastAPI AI Service** (`8000`), and **Next.js Frontend** (`3000`).

### 3. Run Locally Without Docker
```bash
# 1. Spring Boot Backend (port 8080)
./mvnw spring-boot:run

# 2. FastAPI AI Policy Service (port 8000)
cd ai-service && uvicorn app.main:app --reload --port 8000

# 3. Next.js Frontend (port 3000)
npm --prefix frontend install && npm --prefix frontend run dev
```

---

## Testing & Verification

```bash
# 1. Backend Unit & Controller Tests (158 tests)
./mvnw clean test

# 2. AI Policy RAG & Endpoint Tests (44 tests)
pytest ai-service/tests -v

# 3. Frontend Production Build & Typecheck (20 routes)
npm --prefix frontend run build

# 4. Docker Compose Config Validation
docker compose config --quiet
```

---

## Main UI Routes

| Role | Route | Purpose |
|---|---|---|
| **Public / Auth** | `/login`, `/register` | Sign in or register as a customer |
| **Customer** | `/customer/dashboard` | Loan status overview & quick actions |
| **Customer** | `/customer/apply`, `/customer/documents` | Apply for a loan and upload documents |
| **Customer** | `/customer/notifications` | View Checker verification & Manager approval alerts |
| **Customer / Public** | `/customer/ai-assistant`, `/ai-assistant` | Ask questions against active banking policies |
| **Checker** | `/checker/dashboard` | Verify/reject customer documents & forward to Manager |
| **Manager** | `/manager/dashboard` | Approve ("Accept") or reject verified applications |
| **Admin** | `/admin/policies` | Paste policy text or upload PDF/TXT files into the AI vector store |
| **Admin** | `/admin/users`, `/admin/applications`, `/admin/audit` | Manage users, view loans, and inspect audit logs |

---

## API Docs & Further Reading

- **Spring Boot Swagger UI:** `http://localhost:8080/swagger-ui.html`
- **FastAPI AI Docs:** `http://localhost:8000/docs`
- [Local & Cloud Setup Guide](docs/SETUP_GUIDE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [Interview Preparation Guide](docs/INTERVIEW_PREPARATION_GUIDE.md)
