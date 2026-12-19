# Backend

Express + TypeScript API. Start locally with `npm ci` followed by `npm run dev`.
Discovery and recommendation candidates come from the published PostgreSQL
catalog. Natural-language recommendations ask Gemini for validated filters
against the catalog's current genre labels; the backend runs parameterized
queries rather than executing model-generated SQL. `../data/games.csv` is used
to seed/import catalog data, not for runtime recommendations. The server reads
provider and database settings from `.env`; `LLM_PROVIDER=gemini` uses
`LLM_API_KEY`, `LLM_MODEL_FAST`, `LLM_MODEL_EMBED`, and `EMBED_DIM` for
recommendations and rules Q&A.

Available scripts: `npm run dev`, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build`, `npm start`,
`npm run auth:promote -- <email>`, and
`npm run rag:ingest -- <gameId> --checked-on YYYY-MM-DD`.

The PostgreSQL 13 schema is documented in [`../docs/DATABASE.md`](../docs/DATABASE.md).
For a fresh Compose volume, PostgreSQL automatically applies
`src/db/init.sql`, then `src/db/seeds/seed.sql` from
`/docker-entrypoint-initdb.d/`. Only run the initializer on an empty database;
do not re-run it against an existing database volume. The initializer creates the `NOLOGIN`
`boardgame_assistant_reader` role and row-level policies. Gemini never connects
directly to PostgreSQL: the backend validates its query plan, builds
parameterized SQL and executes it in a read-only transaction. The separate
query-planning and grounded-answer prompts are versioned under
`src/ai/prompts/`. User, consent, feedback and evaluation tables are not
granted to the assistant role. Schema changes to existing databases require a
reviewed migration and backup. Apply `src/db/migrations/003_auth_sessions.up.sql`
once to existing databases before deploying the account API; the migration
adds user roles and server-side sessions without deleting existing data.
With Compose, apply it using:

```powershell
docker compose --env-file backend/.env exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /auth-migration.sql'
```

Existing databases must also apply
`src/db/migrations/004_nullable_game_metadata.up.sql` once before loading seed
records with unknown player counts or play times. Compose exposes it as
`/game-metadata-migration.sql`. Apply
`src/db/migrations/005_unaccent_search.up.sql` as `/search-migration.sql` to
enable accent-insensitive catalog search.

## Accounts and permissions

Email/password registration and login create a seven-day PostgreSQL-backed
session. The browser receives only a random HttpOnly, SameSite=Lax cookie;
PostgreSQL stores its SHA-256 hash. Passwords are stored with Node.js scrypt.
State-changing browser requests must have an allowed `Origin`, and login and
registration are rate-limited. Google OAuth, email verification, and password
recovery are not implemented.

Every new account has the `user` role. Administrator access requires both
`role = 'admin'` in the database and that email in the comma-separated
`ADMIN_EMAILS` allowlist. To grant admin access, register the account, add its
email to `ADMIN_EMAILS`, then run `npm run auth:promote -- admin@example.com`
from `backend/` after `npm run build`. The script refuses to promote an email
outside the allowlist. Do not expose admin controls based only on frontend
state; backend admin routes are gated by the same session and role checks.
