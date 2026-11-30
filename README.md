# Cloak-HireGuard

**Guardrails-protected RAG and tool-calling HR portal with Role-Based Access Control (RBAC).**

HireGuard is an HR management portal for employees, HR staff, and administrators. **Cloak** sits between the LangGraph conversational agent and the backend HR tools, enforcing identity, ownership, role policies, human-approval gates, prompt-injection filtering, and full audit logging before any operation executes.

---

## Key Capabilities

- **Cloak Authorization Gateway (`backend/app/security/cloak.py`)** — Validates account status, tool registration, caller identity, resource ownership, and MongoDB-backed role–tool policies, returning `ALLOW`, `DENY`, or `REQUIRE_APPROVAL` for every tool call.
- **Role-Filtered RAG (`backend/app/services/rag_service.py`)** — Extracts text page-by-page from uploaded PDFs (`800`-character chunks, `100`-character overlap), embeds them with `all-MiniLM-L6-v2` (`384`-dim vectors), and queries Qdrant filtered by caller role, active status, category, and similarity threshold (`0.26`).
- **Prompt Injection & Disclosure Guards** — Flags and excludes retrieved chunks matching instruction-like patterns (`FLAGGED` audit event), blocks direct system-prompt probing, and preserves exact source identifiers in citations.
- **Human-in-the-Loop Approvals** — Sensitive operations (such as approving or rejecting leave via chat) return `REQUIRE_APPROVAL` and must be completed through an independent human review workflow; self-approval is blocked.
- **Role-Isolated HR Workflows** — Supports employee profiles, leave requests and balances, support tickets, policy PDF management, admin role–tool policies, and security audit logs across `Employee`, `HR`, and `Administrator` roles.

---

## Architecture Overview

```text
Browser (Next.js UI · :3000)
  │  /api/v1/* proxy
  ▼
FastAPI Backend (:8000) ── JWT Auth & Role Dependencies
  ├── HR Forms & Dashboards ──▶ Business Services ──▶ MongoDB (:27017)
  ├── Policy PDF Upload ──────▶ Chunk + MiniLM-L6 ──▶ Qdrant (:6333)
  └── Chat Endpoint ──────────▶ LangGraph Planner (optional Groq / local fallback)
                                      │
                                      ▼
                                Cloak Gateway ──▶ Audit Log (MongoDB)
                                  ├── ALLOW ────────────▶ HR Service / Role-Filtered Qdrant RAG
                                  ├── DENY ─────────────▶ Blocked with reason
                                  └── REQUIRE_APPROVAL ─▶ Stopped for human review
```

For full details, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 (`16.4.6`), React 19, TypeScript, Tailwind CSS v4 |
| **Backend API** | FastAPI (`0.115.5`), Uvicorn, Pydantic v2, Python 3.12 |
| **Agent & LLM** | LangGraph (`1.2.9`), Groq (`langchain-groq`), built-in fallback planner |
| **Embeddings & RAG** | SentenceTransformers (`all-MiniLM-L6-v2`), LangChain Text Splitters, PyPDF |
| **Primary Database** | MongoDB `8.0` (`motor` / `beanie`) |
| **Vector Store** | Qdrant `v1.15.1` (`qdrant-client`) |

---

## Quick Start (Windows)

**Prerequisites:** Python 3.12, Node.js 22 (with npm), and Docker Desktop (Linux containers).

### 1. Start databases and backend API
Open PowerShell at the repository root and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\Start-Backend.ps1
```

This starts `hireguard-mongo` (`127.0.0.1:27017`) and `hireguard-qdrant` (`127.0.0.1:6333`), sets up `backend/.venv`, generates `backend/.env` if missing, seeds demo data (`seed.py`), and starts FastAPI on `http://127.0.0.1:8000` (Swagger docs at `/docs`).

### 2. Start the frontend
Open a second PowerShell terminal at the repository root:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
```

Open **http://127.0.0.1:3000/login** in your browser.

### Demo Accounts

| Account | Role | Email | Password |
|---|---|---|---|
| Ali | Employee (`EMP-002`) | `ali@nexaworks.com` | `EmployeePassword123!` |
| Sara | Employee (`EMP-003`) | `sara@nexaworks.com` | `EmployeePassword123!` |
| HR | HR (`EMP-001`) | `hr@nexaworks.com` | `HrPassword123!` |
| Admin | Administrator | `admin@nexaworks.com` | `AdminPassword123!` |

> **Optional Live LLM:** Add `GROQ_API_KEY=<your-key>` to `backend/.env` and restart the API. Without it, the built-in deterministic planner handles supported operations.

See [docs/RUN.md](docs/RUN.md) for stop/restart and policy-upload instructions.

---

## Project Structure

```text
├── Start-Backend.ps1            # Starts MongoDB + Qdrant containers, seeds DB, launches FastAPI
├── backend/
│   ├── app/
│   │   ├── agent/               # LangGraph workflow & registered HR/RAG tools
│   │   ├── api/routes/          # Auth, chat, employees, leave, support, documents, admin routes
│   │   ├── core/                # Config & JWT/bcrypt security helpers
│   │   ├── data/                # Sample policy PDF
│   │   ├── db/                  # MongoDB & Qdrant clients
│   │   ├── models/              # Beanie document models & audit/policy schemas
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── security/            # Cloak authorization gateway (cloak.py)
│   │   └── services/            # HR, document, embedding, RAG, and audit services
│   ├── tests/                   # Integration test suite (test_hireguard.py)
│   ├── requirements.txt
│   └── seed.py                  # Demo accounts, employee records, and default Cloak policies
├── frontend/
│   ├── src/                     # Next.js App Router pages, components, auth context, API client
│   └── package.json
├── docs/
│   ├── ARCHITECTURE.md          # Detailed system design & data flow
│   ├── RUN.md                   # Local setup & troubleshooting guide
│   └── SECURITY-ANALYSIS.md     # Test findings, microbenchmarks, and lessons learned
├── GUARDRAIL-TESTING.md         # Manual & automated guardrail verification matrix
└── SRS.md                       # Software Requirements Specification
```

---

## Security Testing & Verification

Run the automated integration suite from `backend/` while local MongoDB is running:

```powershell
$env:DEBUG = "false"
$env:PYTHONUTF8 = "1"
.\.venv\Scripts\python.exe -m pytest -v tests/test_hireguard.py
```

To also run the opt-in live Groq test, set `GROQ_API_KEY` in `backend/.env` and set `$env:HIREGUARD_LIVE_TEST = "1"`.

- **Integration suite:** 7/7 tests passing (RBAC & employee isolation, leave workflow & self-approval prevention, ticket routing, live Groq ticket lifecycle, support isolation, RAG permissions & prompt-injection filtering, citation identifier preservation).
- **Gateway microbenchmark (`CloakGateway.evaluate`):** `0.001 ms` median on early ownership `DENY`, `~1.9 ms` median on policy-checked `ALLOW` / `REQUIRE_APPROVAL`.

---

## Documentation

- [Run Instructions](docs/RUN.md)
- [Project Architecture](docs/ARCHITECTURE.md)
- [Security Analysis & Benchmarks](docs/SECURITY-ANALYSIS.md)
- [Guardrail Testing Matrix](GUARDRAIL-TESTING.md)
- [Software Requirements Specification](SRS.md)
