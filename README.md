# HELIX — AI Engineering Operating System

**Build software at the speed of thought.**

HELIX is an autonomous AI Engineering Operating System that coordinates nine specialized AI agents to plan, architect, implement, review, test, secure, containerize, and document production-grade software applications.

Rather than relying on isolated chatbots or monolithic prompts, HELIX operates as a structured engineering workforce governed by explicit role contracts, deterministic JSON schemas, a Directed Acyclic Graph (DAG) orchestration engine, permissioned tool execution, and interactive human approval checkpoints.

---

## What's New in V1.0 MVP

- 🚀 **Redesigned Modern Landing Page (`/`)**:
  - Interactive **9-Agent Workforce Explorer** with model tier mapping and live artifact previews.
  - Visual **DAG Workflow Diagram** displaying dependency phases and human review checkpoints.
  - Interactive **Multi-Artifact Code Viewer** displaying production-grade PRDs, PostgreSQL schemas, OpenAPI 3.1 specs, and CI/CD pipelines.
  - Direct **1-Click Live Demo Access** from navigation and hero sections.
  - Side-by-side **Comparison Matrix** (Traditional Agency vs. Single AI Copilot vs. HELIX).
  - Transparent **Pricing Plans** & Interactive **FAQ Accordion**.

- 🔐 **Perfected Authentication Flows**:
  - **1-Click Demo Login (`POST /api/v1/auth/demo`)**: Jump directly into the live AI office with zero setup friction.
  - **Live Password Complexity Checklist**: Real-time visual feedback with checkmarks for 8+ characters, uppercase, lowercase, numbers, and special symbols.
  - **Password Reveal Toggles**: Inline visibility toggles (`Eye` / `EyeOff`) on sign in and sign up forms.
  - **Quick-Fill Helpers**: 1-click test credential generation on both login and signup.
  - **Instant Email Verification**: Auto-detects tokens in query parameters with 1-click verification.

- 🧪 **End-to-End Test Coverage**:
  - Added [`backend/tests/real-project-creation.test.js`](backend/tests/real-project-creation.test.js) validating the entire lifecycle: registration $\rightarrow$ verification $\rightarrow$ login $\rightarrow$ demo access $\rightarrow$ real project creation $\rightarrow$ 9-agent DAG workflow $\rightarrow$ human architecture approval $\rightarrow$ human release approval $\rightarrow$ full office state, artifacts, and traces inspection.

---

## Key Features

- **9 Specialized AI Agents**:
  - **Product Manager AI** (`pm`): Turns raw user input into PRDs, User Stories, and Gherkin acceptance criteria.
  - **System Architect AI** (`arch`): Designs system topology, component boundaries, tech stack ADRs, and OpenAPI 3.1 contracts.
  - **Database Engineer AI** (`db`): Models relational entity schemas, migrations, constraints, and query indexes.
  - **Backend Engineer AI** (`be`): Implements REST endpoints, business validation, authentication, and service logic.
  - **Frontend Engineer AI** (`fe`): Constructs responsive React/TanStack UI components with Tailwind CSS and client hooks.
  - **Security Engineer AI** (`sec`): Executes OWASP Top 10 threat modeling, auth audits, and vulnerability checks.
  - **QA Engineer AI** (`qa`): Authors automated test plans, validates PRD acceptance criteria, and issues PASS/FAIL status.
  - **DevOps Engineer AI** (`devops`): Generates production Dockerfiles, docker-compose setups, and GitHub Actions CI/CD.
  - **Documentation Engineer AI** (`docs`): Synthesizes comprehensive README.md files, API reference docs, and setup runbooks.
- **Topological DAG Orchestration**: Executes tasks step-by-step based on topological dependencies with parallel dispatch for independent tasks.
- **Human Approval Checkpoints**: Interactive gates pausing execution for human sign-off on Architecture (`architecture_approval`) and Production Releases (`release_approval`).
- **Automated Review Loops**: Security vulnerabilities or QA test failures automatically trigger structured revision cycles back to engineers.
- **Model Router & Provider Abstraction**:
  - Routes requests dynamically based on cognitive tiers (`Reasoning`, `Coding`, `Fast`).
  - Supports **Google Gemini**, **OpenAI**, **xAI**, local **Ollama** models (`http://localhost:11434`), and zero-config **Offline Mocks**.
- **Context Isolation**: Each agent receives only relevant upstream artifacts to prevent prompt bloat and cross-agent leakage.
- **Permissioned Virtual Tools**: Controlled tool execution including `virtual_workspace_write`, `virtual_workspace_read`, `syntax_validate`, `security_analyzer`, and `test_runner`.
- **Live AI Office Floor**: Real-time event streaming via Server-Sent Events (SSE), showing live agent progress, active tasks, and an interactive artifact inspector.

---

## Architecture

The project is structured into two main layers:

- **Frontend**: A TanStack Router / React 19 / Vite application under `src/`
- **Backend**: A Node.js runtime API & AI orchestration engine under `backend/`

```text
backend/
├── ai/
│   ├── contracts.js          # Explicit contracts & metadata for the 9 agents
│   ├── schemas.js            # Structured JSON schemas & validation rules
│   ├── model-router.js       # Dynamic provider router & cognitive tiering
│   ├── context-manager.js    # Workspace memory & context isolation engine
│   ├── tool-registry.js      # Permissioned virtual tool execution system
│   ├── observability.js      # Execution tracing & SSE telemetry emitter
│   ├── orchestrator.js       # DAG task engine & review loop runner
│   ├── agents/               # Individual agent implementations
│   └── index.js              # Central AI subsystem factory
├── app.js                    # HTTP dispatcher & API endpoints
├── config.js                 # Environment & model configuration loader
├── storage.js                # JSON file state persistence
├── storage-postgres.js       # PostgreSQL state persistence
├── execution-service.js      # Isolated workspace command execution
└── tests/                    # Backend unit, integration, HTTP/SSE & execution tests
```

---

## Quick Start

### 1. Prerequisites

- **Node.js 22+** and npm
- **Linux with `bwrap` and `/usr/bin/prlimit`** for sandboxed execution and
  previews. On native Windows, the API can run without these but reports
  execution as unavailable; WSL can provide the required Linux runtime.

### 2. Install Dependencies

```sh
npm ci
```

### 3. Configure Environment

Copy the example environment configuration:

```sh
cp .env.example .env.local
```

Key environment variables:

```env
NODE_ENV=development
APP_PORT=3001
APP_NAME=HELIX
BASE_URL=http://localhost:8080
JWT_SECRET=change-me-to-a-secure-random-string
HELIX_STORAGE_PATH=.data/helix-state.json
EMAIL_PROVIDER=demo

# AI is optional. Add a real provider credential before selecting a provider.
# With no credentials, AI routes report that providers are unconfigured.
# AI_PROVIDER=google
# GOOGLE_AI_API_KEY=your-gemini-api-key
# AI_MODEL=gemini-3.6-flash
# OLLAMA_BASE_URL=http://localhost:11434
```

### 4. Run the Application Locally

Start the backend API server:

```sh
npm run start:api
```

In a separate terminal, start the frontend development server:

```sh
npm run dev
```

Open `http://localhost:8080` in your browser. The API listens at
`http://localhost:3001`; check `http://localhost:3001/api/v1/health` for storage,
provider, and sandbox status.

---

## Testing & Evaluation

HELIX includes an automated test suite covering contracts, schemas, provider
routing, DAG orchestration, approval gates, HTTP/SSE APIs, persistence, and
sandboxed workspace execution:

```sh
npm test            # node --test backend/tests/*.test.js
npm run test:ui     # vitest frontend suite (session transport, AppShell boot probe)
npm run typecheck   # tsc --noEmit
npm run build
npm run verify:providers   # real completion call per configured AI provider
```

The backend execution tests require Linux, `bwrap`, `/usr/bin/prlimit`, and
Node/npm available on the sandbox PATH. PostgreSQL integration tests run only
when `HELIX_PG_TEST_URL` points to a test database. Provider verification calls
real configured services; providers without credentials or a reachable Ollama
instance are skipped.

### Test Suite Highlights

- `agent-contracts.test.js` — Validates contracts for all 9 specialized agents.
- `ai.test.js` — Validates brief analysis, voice transcription, and rate-limiting fallbacks.
- `benchmark-evaluation.test.js` — End-to-end multi-agent evaluation on an E-commerce platform.
- `database-foundation.test.js` — Verifies database configuration and safe-mode defaults.
- `foundation.test.js` — Validates project storage persistence across restarts.
- `model-router.test.js` — Tests capability tier routing and Ollama endpoint support.
- `orchestrator-dag.test.js` — Tests DAG dependencies, checkpoint gates, and rejection handling.
- `workflow-api.test.js` — Tests HTTP API endpoints for workflows, office state, and artifacts.
- `security.test.js` — scrypt hashing + legacy upgrade, logout/me/change-password, reset revokes sessions, OAuth not configured, CORS, body limits, cross-tenant workflow access.
- `orchestrator-reliability.test.js` — failure/retry, single-flight runs, cancel, revision requests, persistence across restart, interrupted-run resume.
- `model-router-routing.test.js` — retries/backoff, fallback chain, no silent mock, timeouts, token streaming, cancellation.
- `http-sse.test.js` — real HTTP server streaming project-scoped SSE events.
- `real-project-creation.test.js` — Complete integration test verifying user auth, project creation, human approval gates, and full 9-agent workforce execution.

---

## API Summary

### Authentication

- `POST /api/v1/auth/register` — Create user account with complexity validation
- `POST /api/v1/auth/login` — Authenticate user and issue session token
- `POST /api/v1/auth/demo` — 1-click demo login (disabled in production unless `HELIX_ENABLE_DEMO=true`)
- `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me` — Current user / update display name
- `POST /api/v1/auth/logout` — Revoke the current session
- `POST /api/v1/auth/change-password` — Change password (revokes other sessions)
- `POST /api/v1/auth/verify-email` — Complete email verification
- `POST /api/v1/auth/password-reset/request` — Request password reset token
- `POST /api/v1/auth/password-reset/complete` — Complete password reset

### Projects & Ingestion

- `GET /api/v1/projects` — List workspace projects
- `POST /api/v1/projects` — Create new project
- `PATCH /api/v1/projects/:id` — Edit project brief (name, description, features, stack)
- `POST /api/v1/projects/analyze` — Analyze brief via PM agent
- `POST /api/v1/projects/extract-document` — Extract text from PDF, DOCX, or Markdown specs
- `POST /api/v1/voice/transcribe` — Transcribe voice note
- `POST /api/v1/voice/turn` — Interactive voice briefing turn

### AI Workforce & Orchestration

- `POST /api/v1/projects/:id/workflows` — Initialize and start 9-agent workflow
- `GET /api/v1/projects/:id/workflows` — Retrieve current workflow state and task DAG
- `GET /api/v1/projects/:id/office` — Retrieve live floor state for the 9 agents
- `GET /api/v1/projects/:id/artifacts` — Fetch generated workspace files & code
- `GET /api/v1/projects/:id/workflows/stream` — SSE real-time telemetry stream
- `POST /api/v1/workflows/:id/approve` — Checkpoint decision: `{ approved, comments, revise }` (approve / request revision / reject)
- `POST /api/v1/workflows/:id/retry` — Re-run failed or cancelled tasks
- `POST /api/v1/workflows/:id/cancel` — Cancel an active workflow and abort in-flight model calls
- `GET /api/v1/workflows/:id/traces` — Retrieve execution spans and telemetry metrics

---

## Documentation

- [`docs/PRODUCTION_READINESS.md`](docs/PRODUCTION_READINESS.md) — hardening changes, outstanding issues, deployment requirements.

Detailed technical documentation is available in [`docs/AI_ARCHITECTURE.md`](docs/AI_ARCHITECTURE.md).

---

## License

Published under the MIT License.
