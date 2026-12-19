# Boardgame Advisor

Boardgame Advisor is a Vietnamese-language boardgame discovery and rules
learning project. It contains a React web application, an Express API, game
metadata and team-written rules documents, and evaluation fixtures.

> **Project status:** The frontend is a usable demo that runs with Mock Service
> Worker (MSW). The backend implements a smaller set of live API endpoints,
> including email/password accounts and private game shelves.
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
│   │   ├── routes/           # Health, games, recommendations, rules, assistant
│   │   ├── services/         # Catalog loading and recommendation logic
│   │   ├── ai/               # Reserved for AI/RAG implementation
│   │   └── db/               # PostgreSQL init/seed SQL, connection and repositories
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
│   ├── rules/                # 60 Markdown rule documents, including 50 user-provided drafts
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
- A Gemini API key is optional. The backend uses Gemini for natural-language
  recommendations and rules Q&A.

## Run locally

Start the backend in one PowerShell terminal:

```powershell
Set-Location backend
npm ci
Copy-Item .env.example .env
npm run dev
```

The API listens on `http://localhost:3000`. Browsing the catalog and using
structured recommendation filters do not require an AI key. To enable Gemini,
set `LLM_PROVIDER=gemini`, `LLM_API_KEY`, and the model settings in
`backend/.env`. Provider requests happen on the backend; natural-language
recommendations and rules questions require explicit consent before sending
user prompts. Never put provider credentials in a `VITE_*` variable.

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

Compose exposes the frontend at `http://localhost:8080` and the backend API at
`http://localhost:3000` (loopback only by default). Configure `LLM_PROVIDER`,
`LLM_API_KEY`, and the model settings in the root
`.env` file if the backend should call an AI provider. To use `backend/.env`
with Compose, pass `--env-file backend/.env`; that file must also define
`POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD`. Treat this as a
containerized project setup,
not a complete production deployment: authentication, persistence, full API
integration, secrets management, TLS, and operational monitoring still need
deployment-specific work.

### PostgreSQL 13 development database

The root Compose stack includes PostgreSQL 13 with pgvector. It binds host port
5433 to loopback only by default (the default local PostgreSQL port 5432 may
already be in use). From the repository root in PowerShell:

```powershell
docker compose --env-file backend/.env up -d database
docker compose --env-file backend/.env ps database
docker compose --env-file backend/.env exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) AS games FROM games"'
```

On a new PostgreSQL volume, Compose automatically runs the schema initializer
and then the game catalog seed. The seed can also be re-run safely to upsert
catalog records; rule documents are loaded separately with the RAG ingestion
command. If the volume already exists but its database is empty, the scripts
are available as `/docker-entrypoint-initdb.d/001_init.sql` and
`/docker-entrypoint-initdb.d/002_seed.sql`; apply them in that order. Run the
initializer only on an empty database. `docker compose down -v` deletes the
database volume and all data; plain `docker compose down` preserves it.

The games schema permits unknown maximum player counts and play times as
`NULL`; the seed does not invent these values. For an existing schema, apply
`/game-metadata-migration.sql` before re-running the seed and
`/search-migration.sql` to enable accent-insensitive search. Back up existing
databases before schema changes; this project does not currently have a
migration runner.
For an existing database, apply the additive account migration after starting
Compose and before using login:

```powershell
docker compose --env-file backend/.env exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /auth-migration.sql'
```
Compose passes the database connection settings to the backend container.
The backend uses these settings for PostgreSQL-backed rule retrieval. Other
application data and user conversations are not yet persisted.

### Rules ingestion and Q&A

The initial RAG pipeline ingests only team-authored Markdown under
`data/rules/`. Confirm each source and permission in `data/LICENSES.md` before
ingestion. With PostgreSQL and the schema ready, configure the Gemini
`LLM_API_KEY` in `backend/.env`, then run from the repository root:

```powershell
Set-Location backend
$checkedOn = 'YYYY-MM-DD' # Date you last verified the source
npm run rag:ingest -- ti-len --checked-on $checkedOn
```

The backend reads `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL_FAST`,
`LLM_MODEL_EMBED`, `EMBED_DIM`, and PostgreSQL settings from `backend/.env`.
The existing backend `.env` can use `POSTGRES_*` settings for the local
database connection. Ingestion requires an existing PostgreSQL schema, an
available catalog record and a matching reviewed source/license row. The
ingester rejects unresolved merge conflicts in `data/LICENSES.md`. It stages a
version, embeds Markdown sections, then atomically activates it; identical
file hashes are idempotent. Use `--replace` when intentionally ingesting
changed content.
Markdown citations use their numbered section, heading title, and `page: null`;
PDFs are not implemented by this ingestion command. Rule headings must be
numbered at level 2 or 3. The Tiến Lên document states the product's standard
suit order and keeps other play styles clearly labeled as variants.

Start the backend from `backend/` after ingestion:

```powershell
npm run dev
```

In another PowerShell terminal, ask a question only after consenting to send it
to the configured provider:

```powershell
$body = @{
  gameId = 'ti-len'
  question = 'Lá bài nào lớn nhất?'
  privacyConsent = $true
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri 'http://localhost:3000/api/rules/ask' `
  -ContentType 'application/json' -Body $body
```

`POST /api/rules/ask` requires `gameId`, `question`, and
`privacyConsent: true` before sending the question to the configured provider.
It searches only active documents for that game, returns citations constructed
from stored records, and abstains when no evidence is found. Provider failures
are API errors, not generated answers. The frontend remains on its existing
demo flow until its integration is updated to this contract.

## Configuration

| Variable | Application | Purpose |
|---|---|---|
| `NODE_ENV` | Backend | `development`, `test`, or `production` |
| `PORT` | Backend | API port; defaults to `3000` |
| `BACKEND_PORT` | Docker Compose | Host port for the backend API; defaults to `3000` |
| `FRONTEND_ORIGIN` | Backend | Comma-separated allowed browser origins |
| `ADMIN_EMAILS` | Backend | Comma-separated administrator email allowlist |
| `COOKIE_SECURE` | Backend | Secure session cookies; defaults to true in production |
| `LLM_PROVIDER` | Backend only | `gemini` (the only supported provider) |
| `LLM_API_KEY` | Backend only | Gemini API key; never expose to frontend |
| `LLM_MODEL_FAST` | Backend only | Text generation model for recommendations and rules answers |
| `LLM_MODEL_EMBED` | Backend only | Embedding model for rule retrieval |
| `EMBED_DIM` | Backend only | Embedding dimensions; changing model/dimension requires re-ingestion |
| `LLM_TIMEOUT_MS` | Backend only | Provider request timeout in milliseconds |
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
| `GET /api/games` | Lists published PostgreSQL games with search, filters, and pagination |
| `GET /api/games/{id}` | Returns a published game from PostgreSQL |
| `POST /api/recommend` | Applies hard catalog filters; can parse a consented natural-language prompt with the configured provider |
| `POST /api/rules/ask` | Uses PostgreSQL full-text + vector retrieval and returns source-backed citations or abstains |
| `POST /api/assistant/query` | Converts a consented natural-language question into a constrained read-only query, then explains only the returned rows |

See [docs/openapi.yaml](docs/openapi.yaml) for the backend API contract.
`frontend/openapi.discovery.yaml` is a separate frontend discovery/MSW draft; it
is not a substitute for the shared backend contract.

### Integration status

- The discovery page and `GET /api/games` now share a paginated
  `{ items, total, page, pageSize }` response and apply catalog search/filter
  parameters on the backend.
- `GET /api/games` and `/api/recommend` use the published PostgreSQL catalog.
  Natural-language recommendations ask Gemini for validated filters using the
  catalog's current genre labels; the backend builds parameterized SQL and does
  not execute SQL generated by the model. `data/games.csv` is a catalog import
  source, not a runtime recommendation source.
- The live recommendation page sends `prompt` with explicit
  `privacyConsent: true`, then adapts the backend response to its result cards.
  Played/disliked game IDs are filtered on the device and are not sent to the
  provider.
- The `/rules` page uses the same consented natural-language game discovery
  flow, then lets the user choose a game before opening its rules Q&A. The
  `/games/:gameId/rules` route remains available when a game is already selected.
- Frontend mock handlers cover authentication, user shelves, game detail,
  learning/teaching, feedback and admin operations that are not implemented as
  backend routes.
- PostgreSQL is connected for Markdown rules ingestion/Q&A and the constrained
  natural-language database assistant. Account management, session persistence,
  and the remaining frontend flows are not backed by the database yet.
- `/api/assistant/query` lets the configured provider create a validated query
  plan; backend code builds parameterized SQL and executes it in a read-only
  transaction using `boardgame_assistant_reader`. The schema/query rules are
  in `backend/src/ai/prompts/database_query.v1.md`; a separate grounded-answer
  prompt uses only rows returned by the query. Only `games`, `mechanics`,
  `game_mechanics`, and active `rule_documents`/`rule_chunks` are accessible.
  Text matching is case-insensitive. `users`, `consents`, `feedback`,
  `eval_questions`, and all user-owned tables are excluded; personal tables
  remain unavailable until authenticated-user scoping is implemented.

Align the contracts and implement the missing services before using the live
frontend as an integrated application. Keep `docs/openapi.yaml` in sync with
backend behavior and review proposed API changes with the team.

## Data, rules and AI

- `data/games.csv` contains factual metadata with source URLs. Follow
  `data/README.md` when changing its format, and update `data/LICENSES.md` with
  source and permission details in the same change.
- `data/rules/` contains team-written rules material for permitted games. Do not
  add commercial rulebook text or assets without permission.
- In demo mode, frontend rule answers use local mock search. In live mode,
  `/games/:gameId/rules` calls backend `/api/rules/ask` with explicit consent;
  answers display citations from active PostgreSQL chunks, and abstentions are
  surfaced when evidence is insufficient. Other frontend API flows remain
  partially mocked.
- The backend AI integration converts a prompt into structured filters;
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
