# Backend

Express + TypeScript API. Start locally with `npm ci` followed by `npm run dev`.
The server reads the sourced game catalog from `../data/games.csv` relative to
the backend working directory. The server reads provider and database settings
from `.env`; `LLM_PROVIDER=gemini` uses `LLM_API_KEY`, `LLM_MODEL_FAST`,
`LLM_MODEL_EMBED`, and `EMBED_DIM` for recommendations and rules Q&A.

Available scripts: `npm run dev`, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build`, `npm start`, and `npm run rag:ingest -- <gameId> --checked-on YYYY-MM-DD`.

The PostgreSQL 13 schema is documented in [`../docs/DATABASE.md`](../docs/DATABASE.md).
Apply the SQL migration in `src/db/migrations/` before running rules ingestion.
The backend uses PostgreSQL for licensed Markdown rules retrieval and citations.
