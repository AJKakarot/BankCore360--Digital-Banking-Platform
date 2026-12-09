# BankCore360 — Local, Docker & Cloud Setup Guide

> **Security Notice:** Never commit real passwords, database URIs with credentials, or API keys. Keep `.env` local (gitignored) and use secret managers in Render, Vercel, and GitHub Actions.

---

## 1. Prerequisites

- **Java 21+** (JDK 21 Temurin / OpenJDK) & Maven Wrapper (`./mvnw`)
- **Python 3.12+** & `pip`
- **Node.js 20+** & `npm`
- **Docker & Docker Compose** (optional for containerized local stack)
- **PostgreSQL 16+ with pgvector** (Docker or Neon Cloud)

---

## 2. Environment Configuration (`.env`)

Copy the placeholder template and fill in your credentials locally:
```bash
cp .env.example .env
```

### Required Secrets & Key Generation (Production)
1. **RSA-256 JWT Keys (optional PEM override; dev generates ephemeral 2048-bit RSA keys automatically):**
```bash
openssl genpkey -algorithm RSA -out bankcore360-jwt-private.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in bankcore360-jwt-private.pem -out bankcore360-jwt-public.pem
```
2. **Internal Service Token (`INTERNAL_API_SECRET`):** Generate a strong 64-character hex string (`openssl rand -hex 32`) shared between Spring Boot and FastAPI.

---

## 3. Running Locally (Docker Compose Full Stack)

```bash
docker compose up --build -d
```

| Service | Port | Purpose |
|---|---|---|
| PostgreSQL 16 (`pgvector/pgvector:pg16`) | `5432` | Core relational DB, Flyway V1/V2/V3 + AI vectors |
| Redis 7 (`redis:7-alpine`) | `6379` | Sliding-window velocity & API rate limiting |
| Apache Kafka (KRaft) | `9092` | Distributed event streaming & DLT |
| Spring Boot Backend (`app`) | `8080` | Core Banking REST API & Actuator/Prometheus |
| FastAPI AI Service (`ai-service`) | `8000` | Multi-Agent LangGraph Supervisor & RAG |
| Next.js Frontend (`frontend`) | `3000` | Multi-role Web UI |
| Prometheus / Grafana | `9090` / `3001` | Metrics scraping, alerts & dashboards |

---

## 4. Running Services Individually (Dev Mode)

```bash
# 1. Start Infrastructure Only (Postgres, Redis, Kafka)
docker compose up -d postgres redis kafka

# 2. Run Spring Boot Backend
./mvnw spring-boot:run

# 3. Run Python FastAPI AI Service
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 4. Run Next.js Frontend
npm --prefix frontend install
npm --prefix frontend run dev
```

---

## 5. Cloud Deployment Topology (Vercel + Render + Neon)

| Component | Host | Root Directory | Key Environment Variables |
|---|---|---|---|
| **Database** | Neon PostgreSQL | Managed | Enable PostgreSQL 16+ (`<NEON_HOST>`) |
| **Backend Core** | Render (Docker) | `.` (root) | `PORT=8080`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `AI_SERVICE_URL`, `INTERNAL_API_SECRET`, `CORS_ALLOWED_ORIGINS`, `FLYWAY_ENABLED=true`, `JPA_DDL_AUTO=validate` |
| **AI Service** | Render (Python 3) | `ai-service` | `PORT=8000`, `SPRING_BOOT_URL`, `INTERNAL_API_SECRET`, `DATABASE_URL`, `GROQ_API_KEY` or `OPENAI_API_KEY`, `LANGSMITH_TRACING`, `LANGSMITH_API_KEY`, `CORS_ALLOWED_ORIGINS` |
| **Frontend UI** | Vercel (Next.js) | `frontend` | `NEXT_PUBLIC_API_URL=https://<backend>.onrender.com`, `NEXT_PUBLIC_AI_URL=https://<ai>.onrender.com` |

*Tip:* Render Free/Starter tiers spin down after 15 minutes of inactivity. Spring Boot configures fail-fast 5s connect / 12s read timeouts in `AiAssistantService.java`; optional 10-minute health pings (`/actuator/health` & `/api/ai/health`) prevent cold starts.

---

## 6. Running Automated Tests & CI

```bash
# Java Backend (244 tests; Testcontainers run when Docker daemon is active)
./mvnw clean test

# Python AI Service (58 tests; runs cleanly offline via deterministic fallback)
pytest ai-service/tests -v

# Next.js Frontend Production Build (23 routes)
npm --prefix frontend run build
```

GitHub Actions CI (`.github/workflows/ci.yml`) executes all three suites plus `docker compose config --quiet` on every push/PR to `main`.
