# Backend

Express + TypeScript API. Start locally with `npm ci` followed by `npm run dev`.
The server reads the sourced game catalog from `../data/games.csv` relative to
the backend working directory. The server reads provider and database settings
from `.env`; `LLM_PROVIDER=gemini` uses `LLM_API_KEY`, `LLM_MODEL_FAST`,
`LLM_MODEL_EMBED`, and `EMBED_DIM` for recommendations and rules Q&A.

Available scripts: `npm run dev`, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build`, `npm start`, and `npm run rag:ingest -- <gameId> --checked-on YYYY-MM-DD`.

The PostgreSQL 13 schema is documented in [`../docs/DATABASE.md`](../docs/DATABASE.md).
For a fresh database, apply `src/db/init.sql`, then
`src/db/seeds/seed.sql`. Compose exposes these as `/init.sql` and `/seed.sql`.
Only run the initializer on an empty database; do not re-run it against an
existing database volume. The initializer creates the `NOLOGIN`
`boardgame_assistant_reader` role and row-level policies. Gemini never connects
directly to PostgreSQL: the backend validates its query plan, builds
parameterized SQL and executes it in a read-only transaction. The separate
query-planning and grounded-answer prompts are versioned under
`src/ai/prompts/`. User, consent, feedback and evaluation tables are not
granted to the assistant role. Schema changes to existing databases require a
reviewed migration and backup; there is no migration runner yet.
