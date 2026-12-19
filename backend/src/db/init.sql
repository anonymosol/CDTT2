-- Fresh database bootstrap: schema and restricted assistant reader role.
-- Requires PostgreSQL 13 with pgvector available. Apply only to an empty database.

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 120),
  password_hash text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  auth_provider text,
  provider_subject text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  CONSTRAINT users_auth_identity_check CHECK (
    (auth_provider IS NULL AND provider_subject IS NULL)
    OR (auth_provider IS NOT NULL AND provider_subject IS NOT NULL)
  ),
  CONSTRAINT users_auth_method_check CHECK (
    password_hash IS NOT NULL OR provider_subject IS NOT NULL
  )
);
CREATE UNIQUE INDEX users_email_lower_unique ON users (lower(email));
CREATE UNIQUE INDEX users_provider_subject_unique
  ON users (auth_provider, provider_subject)
  WHERE auth_provider IS NOT NULL;

CREATE TABLE auth_sessions (
  token_hash char(64) PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);
CREATE INDEX auth_sessions_user_expires_idx ON auth_sessions (user_id, expires_at);
CREATE INDEX auth_sessions_expires_idx ON auth_sessions (expires_at);

CREATE TABLE games (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  min_players smallint NOT NULL CHECK (min_players BETWEEN 1 AND 20),
  max_players smallint CHECK (max_players BETWEEN min_players AND 20),
  min_play_time integer CHECK (min_play_time > 0),
  max_play_time integer CHECK (max_play_time >= min_play_time),
  weight numeric(2, 1) NOT NULL CHECK (weight BETWEEN 1 AND 5),
  genres text[] NOT NULL DEFAULT '{}',
  description text NOT NULL DEFAULT '',
  source_url text NOT NULL CHECK (source_url ~ '^https?://'),
  status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT games_play_time_pair_check CHECK (
    (min_play_time IS NULL AND max_play_time IS NULL)
    OR (min_play_time IS NOT NULL AND max_play_time IS NOT NULL)
  )
);
CREATE INDEX games_published_players_idx
  ON games (min_players, max_players)
  WHERE status = 'published';
CREATE INDEX games_published_weight_time_idx
  ON games (weight, max_play_time)
  WHERE status = 'published';
CREATE INDEX games_genres_idx ON games USING gin (genres);

CREATE TABLE mechanics (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE game_mechanics (
  game_id text NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  mechanic_id text NOT NULL REFERENCES mechanics(id) ON DELETE RESTRICT,
  is_primary boolean NOT NULL DEFAULT false,
  sort_order smallint NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  PRIMARY KEY (game_id, mechanic_id)
);
CREATE INDEX game_mechanics_mechanic_game_idx
  ON game_mechanics (mechanic_id, game_id);

CREATE TABLE rule_documents (
  id uuid PRIMARY KEY,
  game_id text NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  document_key text NOT NULL CHECK (length(trim(document_key)) BETWEEN 1 AND 200),
  document_version integer NOT NULL CHECK (document_version > 0),
  file_name text NOT NULL CHECK (length(trim(file_name)) BETWEEN 1 AND 255),
  source_format text NOT NULL CHECK (source_format IN ('markdown', 'pdf')),
  file_sha256 char(64) NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  source_url text NOT NULL CHECK (source_url ~ '^https?://'),
  source_license text NOT NULL CHECK (length(trim(source_license)) > 0),
  source_checked_on date NOT NULL,
  page_count integer,
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'ingested', 'failed')),
  is_active boolean NOT NULL DEFAULT false,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ingested_at timestamptz,
  CONSTRAINT rule_documents_game_identity_unique UNIQUE (id, game_id),
  CONSTRAINT rule_documents_version_unique UNIQUE (game_id, document_key, document_version),
  CONSTRAINT rule_documents_hash_unique UNIQUE (game_id, document_key, file_sha256),
  CONSTRAINT rule_documents_active_state_check CHECK (NOT is_active OR status = 'ingested'),
  CONSTRAINT rule_documents_page_count_check CHECK (
    (source_format = 'markdown' AND page_count IS NULL)
    OR (source_format = 'pdf' AND page_count IS NOT NULL AND page_count > 0)
  ),
  CONSTRAINT rule_documents_ingested_at_check CHECK (
    (status = 'ingested' AND ingested_at IS NOT NULL)
    OR (status <> 'ingested' AND ingested_at IS NULL)
  ),
  CONSTRAINT rule_documents_error_state_check CHECK (
    (status = 'failed' AND error_code IS NOT NULL)
    OR (status <> 'failed' AND error_code IS NULL)
  )
);
CREATE UNIQUE INDEX rule_documents_one_active_version_idx
  ON rule_documents (game_id, document_key)
  WHERE is_active;
CREATE INDEX rule_documents_game_status_idx
  ON rule_documents (game_id, status, is_active);

CREATE TABLE rule_chunks (
  id uuid PRIMARY KEY,
  game_id text NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  rule_document_id uuid NOT NULL,
  chunk_key text NOT NULL,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  section text NOT NULL CHECK (length(trim(section)) BETWEEN 1 AND 100),
  section_title text NOT NULL CHECK (length(trim(section_title)) BETWEEN 1 AND 240),
  page integer CHECK (page > 0),
  content text NOT NULL CHECK (length(trim(content)) > 0),
  token_count integer CHECK (token_count > 0),
  content_sha256 char(64) NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  embedding vector,
  embedding_model text,
  embedding_dimensions integer CHECK (embedding_dimensions > 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('simple'::regconfig, coalesce(section_title, '') || ' ' || content)
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rule_chunks_document_game_fk
    FOREIGN KEY (rule_document_id, game_id)
    REFERENCES rule_documents(id, game_id) ON DELETE CASCADE,
  CONSTRAINT rule_chunks_embedding_model_check CHECK (
    (embedding IS NULL AND embedding_model IS NULL AND embedding_dimensions IS NULL)
    OR (embedding IS NOT NULL AND embedding_model IS NOT NULL AND embedding_dimensions IS NOT NULL)
  ),
  CONSTRAINT rule_chunks_document_key_unique UNIQUE (rule_document_id, chunk_key),
  CONSTRAINT rule_chunks_document_index_unique UNIQUE (rule_document_id, chunk_index)
);
CREATE INDEX rule_chunks_game_document_idx
  ON rule_chunks (game_id, rule_document_id);
CREATE INDEX rule_chunks_search_vector_idx
  ON rule_chunks USING gin (search_vector);
CREATE INDEX rule_chunks_embedding_model_idx
  ON rule_chunks (embedding_model)
  WHERE embedding IS NOT NULL;

CREATE TABLE user_games (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id text NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  has_played boolean NOT NULL DEFAULT false,
  owns boolean NOT NULL DEFAULT false,
  wishlist boolean NOT NULL DEFAULT false,
  disliked boolean NOT NULL DEFAULT false,
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  notes varchar(1000),
  last_played_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, game_id),
  CONSTRAINT user_games_last_played_check CHECK (has_played OR last_played_at IS NULL)
);
CREATE INDEX user_games_game_status_idx
  ON user_games (game_id, has_played, owns, wishlist, disliked);
CREATE INDEX user_games_user_rating_idx
  ON user_games (user_id, rating)
  WHERE rating IS NOT NULL;

CREATE TABLE play_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id text NOT NULL REFERENCES games(id) ON DELETE RESTRICT,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  player_count smallint CHECK (player_count BETWEEN 1 AND 20),
  duration_minutes integer CHECK (duration_minutes > 0),
  notes varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT play_sessions_end_after_start_check CHECK (
    ended_at IS NULL OR ended_at >= started_at
  )
);
CREATE INDEX play_sessions_user_started_idx
  ON play_sessions (user_id, started_at DESC);
CREATE INDEX play_sessions_game_started_idx
  ON play_sessions (game_id, started_at DESC);

CREATE TABLE taste_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(preferences) = 'object'),
  profile_source text NOT NULL DEFAULT 'user'
    CHECK (profile_source IN ('user', 'derived', 'mixed')),
  schema_version smallint NOT NULL DEFAULT 1 CHECK (schema_version > 0),
  refreshed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE consents (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL
    CHECK (purpose IN ('ai_prompt_processing', 'personalization', 'history_chat', 'analytics')),
  policy_version text NOT NULL CHECK (length(trim(policy_version)) > 0),
  granted_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  source text NOT NULL CHECK (length(trim(source)) > 0),
  CONSTRAINT consents_withdrawn_after_grant_check CHECK (
    withdrawn_at IS NULL OR withdrawn_at >= granted_at
  )
);
CREATE UNIQUE INDEX consents_one_active_purpose_per_user
  ON consents (user_id, purpose)
  WHERE withdrawn_at IS NULL;
CREATE INDEX consents_user_purpose_history_idx
  ON consents (user_id, purpose, granted_at DESC);

CREATE TABLE chat_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id text REFERENCES games(id) ON DELETE RESTRICT,
  consent_id uuid REFERENCES consents(id) ON DELETE SET NULL,
  title text CHECK (title IS NULL OR length(title) <= 200),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CONSTRAINT chat_sessions_closed_at_check CHECK (
    (status = 'open' AND closed_at IS NULL)
    OR (status = 'closed' AND closed_at IS NOT NULL)
  )
);
CREATE INDEX chat_sessions_user_updated_idx
  ON chat_sessions (user_id, updated_at DESC);

CREATE TABLE messages (
  id uuid PRIMARY KEY,
  chat_session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  sequence_no integer NOT NULL CHECK (sequence_no > 0),
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content text NOT NULL CHECK (length(trim(content)) > 0),
  tool_name text,
  provider text,
  model text,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(citations) = 'array'),
  prompt_tokens integer CHECK (prompt_tokens >= 0),
  completion_tokens integer CHECK (completion_tokens >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_tool_name_check CHECK (
    (role = 'tool' AND tool_name IS NOT NULL AND length(trim(tool_name)) > 0)
    OR (role <> 'tool' AND tool_name IS NULL)
  ),
  UNIQUE (chat_session_id, sequence_no)
);
CREATE INDEX messages_session_created_idx
  ON messages (chat_session_id, created_at);

CREATE TABLE feedback (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  game_id text REFERENCES games(id) ON DELETE RESTRICT,
  message_id uuid REFERENCES messages(id) ON DELETE SET NULL,
  rule_chunk_id uuid REFERENCES rule_chunks(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('correct', 'wrong', 'other')),
  comment varchar(2000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT feedback_resolution_check CHECK (
    (status = 'open' AND resolved_at IS NULL)
    OR (status IN ('resolved', 'rejected') AND resolved_at IS NOT NULL)
  )
);
CREATE INDEX feedback_status_created_idx ON feedback (status, created_at);
CREATE INDEX feedback_game_created_idx ON feedback (game_id, created_at DESC);
CREATE INDEX feedback_user_created_idx ON feedback (user_id, created_at DESC);

CREATE TABLE eval_questions (
  id text NOT NULL,
  game_id text REFERENCES games(id) ON DELETE RESTRICT,
  question_type text NOT NULL CHECK (question_type IN ('factual', 'unanswerable')),
  question text NOT NULL CHECK (length(trim(question)) > 0),
  expected_answer text,
  expected_keywords text[] NOT NULL DEFAULT '{}',
  expected_section text,
  expected_found boolean NOT NULL,
  dataset_version text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  note text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, dataset_version),
  CONSTRAINT eval_questions_expected_shape_check CHECK (
    (question_type = 'factual'
      AND expected_found
      AND expected_answer IS NOT NULL
      AND cardinality(expected_keywords) > 0)
    OR
    (question_type = 'unanswerable'
      AND NOT expected_found
      AND expected_answer IS NULL
      AND cardinality(expected_keywords) = 0)
  )
);
CREATE INDEX eval_questions_game_type_idx
  ON eval_questions (game_id, question_type)
  WHERE active;

DO $$
BEGIN
  CREATE ROLE boardgame_assistant_reader NOLOGIN;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

ALTER ROLE boardgame_assistant_reader
  NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;

REVOKE ALL ON SCHEMA public FROM boardgame_assistant_reader;
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM boardgame_assistant_reader;
GRANT boardgame_assistant_reader TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO boardgame_assistant_reader;
GRANT SELECT ON TABLE games, mechanics, game_mechanics, rule_documents, rule_chunks
  TO boardgame_assistant_reader;

ALTER TABLE games ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS assistant_reader_published_games ON games;
CREATE POLICY assistant_reader_published_games ON games
  FOR SELECT TO boardgame_assistant_reader
  USING (status = 'published');

ALTER TABLE game_mechanics ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS assistant_reader_published_game_mechanics ON game_mechanics;
CREATE POLICY assistant_reader_published_game_mechanics ON game_mechanics
  FOR SELECT TO boardgame_assistant_reader
  USING (
    EXISTS (
      SELECT 1 FROM games g
      WHERE g.id = game_mechanics.game_id AND g.status = 'published'
    )
  );

ALTER TABLE rule_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS assistant_reader_active_rule_documents ON rule_documents;
CREATE POLICY assistant_reader_active_rule_documents ON rule_documents
  FOR SELECT TO boardgame_assistant_reader
  USING (
    status = 'ingested'
    AND is_active = true
    AND EXISTS (
      SELECT 1 FROM games g
      WHERE g.id = rule_documents.game_id AND g.status = 'published'
    )
  );

ALTER TABLE rule_chunks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS assistant_reader_active_rule_chunks ON rule_chunks;
CREATE POLICY assistant_reader_active_rule_chunks ON rule_chunks
  FOR SELECT TO boardgame_assistant_reader
  USING (
    EXISTS (
      SELECT 1
      FROM rule_documents d
      WHERE d.id = rule_chunks.rule_document_id
        AND d.game_id = rule_chunks.game_id
        AND d.status = 'ingested'
        AND d.is_active = true
        AND EXISTS (
          SELECT 1 FROM games g
          WHERE g.id = rule_chunks.game_id AND g.status = 'published'
        )
    )
  );

COMMIT;
