# PostgreSQL data model

This is the first persistence schema for the 13 entities in `docs/SPEC.md`,
plus `rule_documents`, which records the provenance and lifecycle of RAG source
files.
It targets PostgreSQL 13 and requires the `pgvector` extension for `rule_chunks.embedding`.
Fresh Compose volumes automatically run `backend/src/db/init.sql` for the
complete schema and restricted assistant-reader role, followed by
`backend/src/db/seeds/seed.sql` for catalog data. Existing databases retain their current schema and data; this
repository does not currently include a general migration runner or the
former baseline migration files. Incremental schema changes are applied
manually from `backend/src/db/migrations/`.

## Implemented RAG persistence

The backend has a PostgreSQL connection pool in `backend/src/db/pool.ts`, a
parameterized game catalog repository in
`backend/src/db/gameCatalogRepository.ts`, and a rules repository in
`backend/src/db/ruleRepository.ts`. The discovery API reads published games
from PostgreSQL and supports server-side search, filters, and pagination.
Natural-language recommendations use the same published catalog: Gemini
returns validated preference filters using the database's current genre
vocabulary, then the backend executes parameterized SQL. The model never emits
or executes SQL. `data/games.csv` is an import/seed source, not a separate
runtime recommendation catalog.
Rules ingestion uses the schema's `rule_documents` and `rule_chunks` tables;
the Q&A path filters to published games and active, ingested documents, then
combines full-text and same-model vector rankings with reciprocal-rank fusion.

The current ingester reads published games from PostgreSQL and accepts
team-authored Markdown registered in `data/LICENSES.md`. It records the
catalog source URL, license row, file hash, document version and check date;
citations use numbered sections and a null page. For the 50 user-provided
documents, catalog URLs are metadata references only; their rule content is
explicitly marked as not independently verified. Gemini embeddings default to
`gemini-embedding-001` with 768 dimensions.
Email/password accounts and the game shelf are connected to the backend;
consents, chat history, feedback and evaluation persistence are not.

## Tables and responsibilities

| Table | Grain and purpose | Main relations |
|---|---|---|
| `users` | One account; stores normalized-by-application email, scrypt password hash or external identity, role, and account timestamps. Never store a raw password. | Parent of user-owned data and sessions |
| `auth_sessions` | One revocable login session; stores only a SHA-256 token hash and expiry. | Belongs to one user; cascade-deleted with that account |
| `games` | One catalog entry, keyed by its existing slug such as `ti-len`; metadata and publication state. Maximum players and play times may be null when unknown. | Referenced by mechanics, rules, shelves, plays, chats, feedback and evaluation |
| `mechanics` | Controlled vocabulary of game mechanics. | Many-to-many with games |
| `game_mechanics` | One mechanic assignment per game, including display ordering and primary marker. | Join table for `games` and `mechanics` |
| `rule_documents` | One version of a logical, permitted rules file; stores source/license provenance, hash, ingestion state and whether it is active. | Belongs to a game; parent of chunks |
| `rule_chunks` | One citable section/chunk from one rules document version. | Belongs to the matching game and document; can be cited by messages/feedback |
| `user_games` | One user's independent status/rating/note for one game. Status flags intentionally are not mutually exclusive. | Composite key `(user_id, game_id)` |
| `play_sessions` | One recorded play occurrence for an authenticated user and game. | Belongs to a user and game |
| `taste_profiles` | One current structured preference profile per user; JSON is versioned and validated by the API. | One-to-one with user |
| `consents` | Durable, purpose-specific consent grant; withdrawal timestamps preserve the prior grant record. | Belongs to a user; may be referenced by a persisted chat |
| `chat_sessions` | One persisted conversation for an authenticated user. Guest requests can still be served without persisting chat history. | Belongs to user; optional game and consent |
| `messages` | Ordered user, assistant, or tool turns. Citations are stored as a JSON array containing stable chunk IDs and display-ready source/section fields. | Belongs to chat session |
| `feedback` | A user or guest report about an answer, game or rule chunk; admin workflow status. | Optional references to user, game, message and chunk |
| `eval_questions` | Versioned evaluation fixture imported from `eval/questions.json`; permits a null game for out-of-catalog questions. | Optional game reference |

## Relationship overview

```text
games 1---* rule_documents 1---* rule_chunks
users 1---* user_games *---1 games
users 1---* play_sessions *---1 games
users 1---1 taste_profiles
users 1---* consents
users 1---* chat_sessions 1---* messages
games *---* mechanics (through game_mechanics)
games 1---* eval_questions
messages/rule_chunks/games/users 1---* feedback (all feedback links optional)
```

`rule_documents` uses `(game_id, document_key)` to identify a logical source
and `document_version` to identify its revision. `file_sha256` makes repeated
imports idempotent. `source_format` is `markdown` or `pdf`; Markdown must have
`page_count = NULL`, while PDF ingestion records a real positive page count.
At most one version of a logical document can be active. A failed staging
version is never activated and does not replace the previous active version.

`rule_chunks` references both `rule_document_id` and `game_id` through a
composite foreign key so chunks cannot be attached to a document for another
game. `page` is nullable; `section` is the canonical citation anchor for the
team-authored Markdown rules. Embedding model and dimensions are stored beside
the vector and must be checked by the application before comparing vectors.

Hard deletion of a user cascades their private shelf, play history, taste profile,
consents, chats and messages. Feedback authored by that user is retained with
`user_id = NULL` for moderation statistics. Games are archived rather than
deleted once referenced, so game history, citations and evaluation fixtures do
not silently disappear.

## Data flows and transaction boundaries

1. **Catalog import:** validate each `games.csv` row, then upsert `games`.
   Import mechanics separately and upsert `game_mechanics` in the same
   transaction. Keep source attribution with catalog metadata. The importer
   must normalize the CSV genre separator and use the exact genre vocabulary
   from `data/README.md`.
2. **Rules ingestion:** verify permission/license metadata, create a staging
   `rule_documents` row with `status = 'processing'` and `is_active = false`,
   split content by section, compute hashes, and insert chunks. Markdown
   citations use `section` and `page = NULL`; only a source with real physical
   pages may populate `page`. Generate embeddings only on the backend. After
   validating all chunks, activate the new document version and deactivate the
   previous version with the same `(game_id, document_key)` in one transaction.
   On failure, mark the staging document failed while keeping the previous
   active version untouched.
3. **Account creation:** normalize email before insert and hash passwords in
   the application (Argon2id recommended). The database uniqueness index on
   `lower(email)` handles concurrent duplicates. External login identity is
   represented by `(auth_provider, provider_subject)`.
4. **Shelf update:** upsert exactly one `user_games` row per user/game. The
   four flags can coexist, and rating is either `NULL` or an integer from 1 to
   5. Guest shelf remains local to IndexedDB until account merge succeeds.
5. **Play logging:** insert `play_sessions` and upsert `user_games` to set
   `has_played = true` and advance `last_played_at` in one transaction. A
   failed transaction must leave both unchanged.
6. **Preference refresh:** derive `taste_profiles.preferences` from explicit
   user preferences, shelf signals and play history; mark `profile_source`
   (`user`, `derived`, or `mixed`) and update it atomically. Recommendation
   hard filters remain authoritative regardless of profile/LLM output.
7. **Consent and AI chat:** consent is purpose-specific, with distinct
   `ai_prompt_processing`, `personalization`, `history_chat`, and `analytics`
   purposes. A new grant creates a row; withdrawal sets `withdrawn_at`.
   Before sending a prompt to an external provider, the service must apply the
   per-request consent gate defined by OpenAPI and, for an account, verify any
   required active durable consent for that same user. Do not infer consent for
   one purpose from another. Guest requests may be processed with explicit
   request consent but must not persist prompt/message content. Persisted chat
   requires authentication and active history consent. If consent behavior
   changes, update and review `docs/openapi.yaml` with the team first.
8. **Chat turn:** persist the user message, assistant response and citations
   together only after response validation. Increment `sequence_no` under a
   transaction/row lock so concurrent requests cannot duplicate turn numbers.
   A rules answer with insufficient evidence is stored as an explicit
   abstention with an empty citation array, not as a fabricated answer.
9. **Feedback:** submit feedback with the relevant message/chunk/game IDs when
   available. The API must verify that a referenced message belongs to the
   current user's chat; database foreign keys alone do not enforce ownership.
10. **Evaluation:** import the checked-in JSON dataset using `id` and
    `dataset_version`; keep the file as source of truth until the team chooses
    database-managed evaluation authoring. Null `game_id` is valid for
    out-of-catalog/unanswerable cases.

## PostgreSQL and vector search notes

- The schema contains the 13 entities from `docs/SPEC.md`, `rule_documents`,
  and the `auth_sessions` infrastructure table. Install `pgvector` on the PostgreSQL 13 server before
  applying `init.sql`. The initializer creates the extension, but the database
  role may need an administrator to install it first.
- `embedding` uses pgvector's unconstrained `vector` type. The current backend
  defaults to `gemini-embedding-001` / 768 dimensions, stores the model and
  dimensions with each chunk, and filters vector search by both values.
  Validate the returned vector dimension before persistence and search.
- No ANN index is created yet. With the current small rules corpus, exact
  search is sufficient. After selecting and pinning one embedding model and
  dimensions, add a matching HNSW/IVFFlat index and benchmark it before
  changing retrieval behavior.
- `search_vector` has a PostgreSQL full-text GIN index as a lexical retrieval
  baseline. The `simple` dictionary avoids English stemming assumptions. Do
  not mark a mutable `unaccent` wrapper as immutable merely to build an index;
  test Vietnamese diacritic behavior and index rebuild requirements first.
- JSONB is used only for evolving preference/citation payloads. Validate its
  shape in TypeScript at runtime; it is not a substitute for relational keys.

## Migration and operational guidance

For a fresh Compose volume, the PostgreSQL entrypoint applies `init.sql` and
then `seeds/seed.sql` once. The seed is idempotent and updates catalog fields
for existing game IDs without changing their publication status. It does not create user
data, mechanic assignments, rule documents/chunks, or evaluation rows: those
require authenticated workflows, reviewed source data, RAG ingestion, or the
versioned evaluation dataset. Never re-run `init.sql` against an existing
database. For an existing database, apply
`backend/src/db/migrations/003_auth_sessions.up.sql` if auth has not been added,
and `backend/src/db/migrations/004_nullable_game_metadata.up.sql` before loading
the current seed. The latter allows unknown catalog values to remain null
instead of fabricating estimates. Apply
`backend/src/db/migrations/005_unaccent_search.up.sql` to enable the catalog
search function on existing databases. Back up existing databases before schema changes and
create a reviewed, reversible migration for each future change; a general
migration runner is not yet included.

The initializer and seed were validated against PostgreSQL 13 with pgvector in
an isolated database. The authentication migration and account APIs have
focused tests; a transactional RAG repository integration test validates
retrieval. There is not yet a full catalog importer or persistence for all
other application entities. Do not claim those features are live merely
because their tables exist.
