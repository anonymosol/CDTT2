# Boardgame Advisor

Boardgame Advisor helps a group find a game that fits its players, time, and
preferred complexity. This repository now contains a runnable MVP for catalog
browsing, hard-filtered recommendations, and evidence-safe rules Q&A.

> **Scope status:** The original project proposal also describes accounts,
> history, licensed rules ingestion/RAG, admin tools, and 40–60 catalog entries.
> Those features are not present yet. No user/account data or rules corpus is
> fabricated; the shipped catalog is intentionally empty until sourced records
> are added to `data/games.csv`.

## What works

- React + TypeScript web application with responsive catalog filters and
  natural-language recommendation form.
- Express + TypeScript API with `GET /api/games`, `POST /api/recommend`,
  `POST /api/rules/ask`, and `GET /api/health`.
- Recommendation constraints are applied in backend code. OpenAI may translate
  a prompt into filters, but it cannot select a game outside the catalog.
- Natural-language prompts are sent to OpenAI only after explicit user consent.
  Prompts are not persisted by this application; the UI warns users not to
  include personal information.
- Rules questions explicitly abstain until licensed source documents and
  retrieval are installed.
- Docker production build and GitHub Actions checks for both applications.

## Requirements

- Node.js 22 (Node.js 20+ is supported by the backend package).
- npm.
- Docker Engine + Compose plugin for the containerized production run.
- Optional OpenAI API key for natural-language preference parsing. Structured
  filters and catalog browsing do not require a key.

## Development

In PowerShell, open two terminals from the repository root.

```powershell
# Terminal 1
Copy-Item backend/.env.example backend/.env
Set-Location backend
npm ci
npm run dev
```

```powershell
# Terminal 2
Set-Location frontend
npm ci
npm run dev
```

The web app is at `http://localhost:5173`; the API is at
`http://localhost:3000`. Vite proxies `/api` requests to the backend. Set
`OPENAI_API_KEY` in `backend/.env` to enable natural-language recommendations.
The user must also consent in the UI before their prompt is sent to OpenAI. Do
not put provider keys in frontend configuration.

### Catalog data

Add one CSV row per game to `data/games.csv`. Columns:

`id,name,players_min,players_max,play_time_min,play_time_max,weight,genres,description,source_url`

Use `|` between multiple genres. Every row must have a valid source URL; record
the source and permission/license basis in `data/LICENSES.md`. Do not add
commercial rules text or images without permission. The API validates imported
rows and fails explicitly if metadata is malformed.

## Tests and builds

```powershell
Push-Location backend
npm ci
npm test
npm run typecheck
npm run lint
npm run build
npm run eval
Pop-Location

Push-Location frontend
npm ci
npm test
npm run typecheck
npm run build
Pop-Location
```

To run the compiled backend as production mode locally, build it first, then
start it with `NODE_ENV=production` and probe `GET /api/health`. The full
containerized production smoke test is:

```powershell
docker compose up --build -d
Invoke-RestMethod http://localhost:8080/api/health
docker compose down
```

Set `OPENAI_API_KEY` in the shell or a root `.env` file before `docker compose`
if natural-language recommendations are required. The web service is exposed
at `http://localhost:8080`.

## Configuration

| Variable | Used by | Purpose |
|---|---|---|
| `NODE_ENV` | Backend | `development`, `test`, or `production` |
| `PORT` | Backend | API listen port (default `3000`) |
| `FRONTEND_ORIGIN` | Backend | Allowed browser origin |
| `OPENAI_API_KEY` | Backend only | Enables prompt-to-filter interpretation |
| `OPENAI_MODEL` | Backend only | OpenAI chat-completions model |
| `VITE_API_BASE_URL` | Frontend build | Optional API base URL; defaults to `/api` |

## API contract

`docs/openapi.yaml` is the contract for the currently implemented API. Errors
use a consistent JSON envelope. `POST /api/recommend` accepts either a natural
language `prompt` or structured `preferences`; structured preferences work
without an OpenAI key. All candidates are filtered against catalog facts in
application code.

## Known gaps before the original product scope is complete

- User registration/login, consent, profile/history, data export/deletion, and
  guest merge.
- Database persistence, migrations, and seed workflow.
- Licensed rule documents, ingestion/chunking, hybrid retrieval, citations,
  learning summaries, and setup checklists. Rules Q&A currently returns an
  explicit `found: false`.
- Admin review, feedback persistence, and game/document management.
- A sourced 40–60 game catalog and a substantive AI evaluation dataset.
- PWA installation/offline behavior.
- Selection of a source-code license for the repository.

The evaluation runner expects reviewed cases in `eval/questions.json`; the
checked-in dataset is empty and therefore produces no quality score. The gaps
above need product decisions, licensed/source data, and focused
implementation before this is described as a complete production product.
The current Docker deployment is a production-mode application container setup,
not a claim that those missing business features are implemented.

## Project layout

```text
backend/       Express API and tests
frontend/      React + Vite browser application and tests
data/          Sourced catalog CSV and license/source record
docs/          Product specification, API contract, and evaluation notes
eval/          Evaluation fixtures and runner
```
