# Boardgame Advisor

Boardgame Advisor is a Vietnamese-language boardgame discovery and rules
learning project. It contains a React web application, an Express API, game
metadata and team-written rules documents, and evaluation fixtures.

> **Project status:** The frontend is a usable demo that runs with Mock Service
> Worker (MSW). The backend implements a smaller set of live API endpoints.
> The frontend's demo account, shelf, recommendations, learning, rules and admin
> flows are not all backed by production services. See [Integration status](#integration-status)
> before switching the frontend to live mode.

## Repository layout

```text
.
├── backend/                  # Express + TypeScript API
│   ├── src/
│   │   ├── config/           # Environment configuration
│   │   ├── middleware/       # API errors and not-found handling
│   │   ├── routes/           # Health, games, recommendations, rules
│   │   ├── services/         # Catalog loading and recommendation logic
│   │   ├── ai/               # Reserved for AI/RAG implementation
│   │   └── db/               # Reserved for persistence and migrations
│   └── tests/                # Backend tests
├── frontend/                 # React + TypeScript + Vite + Tailwind app
│   ├── src/
│   │   ├── app/              # Shared layout
│   │   ├── api/              # API client, schemas, generated API types
│   │   ├── components/       # Shared interface components
│   │   ├── mocks/            # MSW handlers, demo data, local rules search
│   │   ├── pages/            # Discovery, library, learning, rules, admin, etc.
│   │   ├── storage/          # Guest shelf storage
│   │   ├── store/            # Shared frontend state
│   │   └── pwa/              # PWA update notice
│   ├── e2e/                  # Playwright browser tests
│   ├── public/               # PWA assets and mock service worker
│   └── scripts/              # Artwork and visual-check scripts
├── data/
│   ├── games.csv             # 14 boardgame metadata records
│   ├── rules/                # 10 team-written rules documents
│   ├── LICENSES.md           # Sources, attribution, and content restrictions
│   └── README.md             # Data formats and contribution rules
├── docs/                     # Product spec, API contract, design and reports
├── eval/                     # 64 rules questions and 20 personas
├── docker-compose.yml        # Container definitions
└── AGENTS.md                 # Repository guidance
```

For detailed frontend setup and workflows, see [frontend/README.md](frontend/README.md).
Data contribution rules are in [data/README.md](data/README.md).

## Requirements

- Node.js 22.12 or later and npm for the frontend.
- Node.js 20 or later and npm for the backend. Using Node.js 22 for both is
  recommended.
- Docker Compose is optional and only needed for the container setup.
- An OpenAI API key is optional. It is used by the backend only for natural-
  language preference parsing.

## Run locally

Start the backend in one PowerShell terminal:

```powershell
Set-Location backend
npm ci
Copy-Item .env.example .env
npm run dev
```

The API listens on `http://localhost:3000`. Browsing the catalog and using
structured recommendation filters do not require an OpenAI key. To enable
natural-language recommendations, set `OPENAI_API_KEY` in `backend/.env`.
Prompts require explicit consent in the API request before being sent to OpenAI.
Never put provider credentials in a `VITE_*` variable.

Start the frontend in a second terminal:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open `http://127.0.0.1:5173/games`. Development uses MSW demo data by default;
the frontend can be explored without the backend, a database, or an API key.
Demo data includes fictional discovery games and simulated account/session
behavior. Do not enter real credentials or personal information in demo mode.

## Frontend modes

The frontend is in **demo mode** by default during development:

- MSW intercepts API calls and supplies demo responses.
- Catalog discovery, recommendations, account screens, the shelf, rules
  learning, teaching, scoring and admin flows can be explored in the UI.
- Demo recommendations and rules search are local simulations, not live LLM
  recommendations or a production RAG service.

To try the frontend against the backend, create `frontend/.env.local`:

```dotenv
VITE_API_MODE=live
VITE_API_BASE_URL=
```

Restart Vite after changing the environment. **Live integration is incomplete:**
the frontend API client and `frontend/openapi.discovery.yaml` use some request
and response shapes that differ from the backend API in `docs/openapi.yaml`.
Several frontend features also have MSW handlers but no backend endpoint yet.
The mismatch is described in [Integration status](#integration-status); turning
off MSW does not make those features production-ready.

## Production and containers

Build and preview the live frontend from `frontend/`:

```powershell
npm run build
npm run preview
```

The normal build targets live APIs. To preview the simulated experience instead:

```powershell
npm run build:demo
npm run preview
```

The live build includes PWA support. The demo build disables the PWA service
worker because MSW uses the browser service-worker scope. The service worker
caches application assets, not API responses or personal data. See
[frontend/README.md](frontend/README.md) for PWA, troubleshooting, and browser
test instructions.

The repository also includes Dockerfiles and Compose configuration:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Set a strong local POSTGRES_PASSWORD in .env before starting.
docker compose up --build
```

Compose exposes the frontend at `http://localhost:8080`. Configure
`OPENAI_API_KEY` in the environment or a root `.env` file if the backend should
parse natural-language requests. Treat this as a containerized project setup,
not a complete production deployment: authentication, persistence, full API
integration, secrets management, TLS, and operational monitoring still need
deployment-specific work.

### PostgreSQL 13 development database

The root Compose stack includes PostgreSQL 13 with pgvector. It binds host port
5433 to loopback only by default (the default local PostgreSQL port 5432 may
already be in use). From the repository root in PowerShell:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env and set a strong local POSTGRES_PASSWORD.
docker compose up -d database
docker compose ps database
docker compose exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /migrations/001_initial_schema.up.sql'
docker compose exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /db-tests/verify-schema.sql'
```

The schema smoke test runs in a transaction and rolls back its fixture rows.
`docker compose down` stops the stack but preserves the named database volume.
Do not use `down -v` unless you intend to delete the local database.
Compose passes the database connection settings to the backend container.
The backend currently validates these settings but does not yet perform
database queries or persist application data; this remains a development/test
database.

## Configuration

| Variable | Application | Purpose |
|---|---|---|
| `NODE_ENV` | Backend | `development`, `test`, or `production` |
| `PORT` | Backend | API port; defaults to `3000` |
| `FRONTEND_ORIGIN` | Backend | Allowed browser origin |
| `OPENAI_API_KEY` | Backend only | Enables natural-language preference parsing |
| `OPENAI_MODEL` | Backend only | OpenAI chat-completions model |
| `DATABASE_HOST` | Backend | PostgreSQL host (`database` in Compose) |
| `DATABASE_PORT` | Backend | PostgreSQL port (`5432` in Compose, `5433` on the host by default) |
| `DATABASE_NAME` | Backend | PostgreSQL database name |
| `DATABASE_USER` | Backend | PostgreSQL role |
| `DATABASE_PASSWORD` | Backend | PostgreSQL password; keep it in ignored `.env` |
| `POSTGRES_DB` | Docker Compose | PostgreSQL database name |
| `POSTGRES_USER` | Docker Compose | PostgreSQL application role |
| `POSTGRES_PASSWORD` | Docker Compose | Local PostgreSQL password; keep it in ignored `.env` |
| `POSTGRES_PORT` | Docker Compose | Host port bound to loopback; defaults to `5433` |
| `VITE_API_MODE` | Frontend | `demo` for MSW or `live` for API calls |
| `VITE_API_BASE_URL` | Frontend | Optional API origin/base URL |

Templates are provided in [.env.example](.env.example),
[backend/.env.example](backend/.env.example), and
[frontend/.env.example](frontend/.env.example).

## API and implementation status

The current backend routes are:

| Route | Current behavior |
|---|---|
| `GET /api/health` | Health check |
| `GET /api/games` | Loads and filters `data/games.csv` |
| `POST /api/recommend` | Applies hard catalog filters; can parse a consented natural-language prompt with OpenAI |
| `POST /api/rules/ask` | Returns `found: false` because backend rules retrieval is not implemented |

See [docs/openapi.yaml](docs/openapi.yaml) for the backend API contract.
`frontend/openapi.discovery.yaml` is a separate frontend discovery/MSW draft; it
is not a substitute for the shared backend contract.

### Integration status

- The backend currently returns catalog results as `{ items, total }`; the
  frontend discovery client expects an array plus pagination headers.
- The backend recommendation endpoint accepts `prompt` with
  `privacyConsent: true`, or structured `preferences`. The frontend client
  currently sends a `query` and `excludedIds`.
- Frontend mock handlers cover authentication, user shelves, game detail,
  learning/teaching, feedback and admin operations that are not implemented as
  backend routes.
- The backend has no database, account system, session persistence, or licensed
  rules retrieval pipeline yet.

Align the contracts and implement the missing services before using the live
frontend as an integrated application. Keep `docs/openapi.yaml` in sync with
backend behavior and review proposed API changes with the team.

## Data, rules and AI

- `data/games.csv` contains factual metadata with source URLs. Follow
  `data/README.md` when changing its format, and update `data/LICENSES.md` with
  source and permission details in the same change.
- `data/rules/` contains team-written rules material for permitted games. Do not
  add commercial rulebook text or assets without permission.
- Frontend rule answers run through local mock search and cite rule sections.
  Backend `/api/rules/ask` currently abstains rather than inventing answers or
  citations.
- The backend OpenAI integration converts a prompt into structured filters;
  backend code, not the model, filters and ranks catalog candidates.
- `eval/questions.json` and `eval/personas.json` are versioned evaluation
  fixtures. See [eval/README.md](eval/README.md) and [docs/EVAL.md](docs/EVAL.md)
  for their schemas and evaluation status.

## Tests and checks

Run backend checks from `backend/`:

```powershell
npm ci
npm test
npm run typecheck
npm run lint
npm run build
```

Run frontend checks from `frontend/`:

```powershell
npm ci
npm run api:generate
npm run typecheck
npm test
npm run lint
npx playwright install chromium
npm run test:e2e
npm run build
```

CI runs dependency audits and backend linting, plus type checks, tests, and
builds for both applications. Frontend lint, Playwright, and visual/PWA checks
are available locally and documented in
[docs/FRONTEND_VALIDATION.md](docs/FRONTEND_VALIDATION.md).

## Project documentation

- [docs/SPEC.md](docs/SPEC.md) — product scope and requirements.
- [docs/openapi.yaml](docs/openapi.yaml) — current backend API contract.
- [docs/FRONTEND_GUIDE.md](docs/FRONTEND_GUIDE.md) — frontend implementation walkthrough.
- [docs/DESIGN.md](docs/DESIGN.md) — UI design system and layout.
- [docs/FRONTEND_VALIDATION.md](docs/FRONTEND_VALIDATION.md) — recorded frontend checks and their limits.
- [docs/AI_LOG.md](docs/AI_LOG.md) and [docs/AI_TOOL_COMPARISON.md](docs/AI_TOOL_COMPARISON.md) — AI-assisted work log and comparison status.
- [docs/report/](docs/report/) — project report material.
- [docs/testing/](docs/testing/) — user-testing plan.
