\set ON_ERROR_STOP on

BEGIN;

DO $$
DECLARE
  core_table_count integer;
BEGIN
  IF current_setting('server_version_num')::integer < 130000
    OR current_setting('server_version_num')::integer >= 140000 THEN
    RAISE EXCEPTION 'Expected PostgreSQL 13, got %', current_setting('server_version');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'vector'
  ) THEN
    RAISE EXCEPTION 'pgvector extension is not installed';
  END IF;

  SELECT count(*) INTO core_table_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
    AND table_type = 'BASE TABLE'
    AND table_name = ANY (ARRAY[
      'users', 'games', 'mechanics', 'game_mechanics', 'rule_documents',
      'rule_chunks', 'user_games', 'play_sessions', 'taste_profiles',
      'consents', 'chat_sessions', 'messages', 'feedback', 'eval_questions'
    ]);

  IF core_table_count <> 14 THEN
    RAISE EXCEPTION 'Expected 14 core tables, found %', core_table_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'rule_chunks'
      AND column_name = 'page'
      AND is_nullable = 'YES'
  ) THEN
    RAISE EXCEPTION 'rule_chunks.page must be nullable for Markdown citations';
  END IF;
END
$$;

INSERT INTO games (
  id, name, min_players, max_players, min_play_time, max_play_time,
  weight, genres, description, source_url
) VALUES (
  'schema-smoke-game', 'Schema Smoke Game', 2, 4, 10, 30,
  1.0, ARRAY['family'], 'Temporary row for migration smoke tests.',
  'https://example.invalid/schema-smoke-game'
);

INSERT INTO rule_documents (
  id, game_id, document_key, document_version, file_name, source_format,
  file_sha256, source_url, source_license, source_checked_on, page_count,
  status, is_active, ingested_at
) VALUES (
  '00000000-0000-4000-8000-000000000001', 'schema-smoke-game',
  'smoke-rules', 1, 'smoke-rules.md', 'markdown', repeat('a', 64),
  'https://example.invalid/smoke-rules', 'Test-only fixture',
  DATE '2026-12-12', NULL, 'ingested', true, now()
);

INSERT INTO rule_chunks (
  id, game_id, rule_document_id, chunk_key, chunk_index, section,
  section_title, page, content, token_count, content_sha256
) VALUES (
  '00000000-0000-4000-8000-000000000002', 'schema-smoke-game',
  '00000000-0000-4000-8000-000000000001', 'section-1-0', 0,
  '1', 'Objective', NULL, 'A temporary rules chunk.', 4, repeat('b', 64)
);

DO $$
BEGIN
  BEGIN
    INSERT INTO rule_documents (
      id, game_id, document_key, document_version, file_name, source_format,
      file_sha256, source_url, source_license, source_checked_on, page_count,
      status, is_active, ingested_at
    ) VALUES (
      '00000000-0000-4000-8000-000000000003', 'schema-smoke-game',
      'smoke-rules', 2, 'smoke-rules-v2.md', 'markdown', repeat('c', 64),
      'https://example.invalid/smoke-rules-v2', 'Test-only fixture',
      DATE '2026-12-12', NULL, 'ingested', true, now()
    );
    RAISE EXCEPTION 'Expected only one active document version per key';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO rule_documents (
      id, game_id, document_key, document_version, file_name, source_format,
      file_sha256, source_url, source_license, source_checked_on, page_count
    ) VALUES (
      '00000000-0000-4000-8000-000000000004', 'schema-smoke-game',
      'invalid-markdown', 1, 'invalid.md', 'markdown', repeat('d', 64),
      'https://example.invalid/invalid', 'Test-only fixture',
      DATE '2026-12-12', 1
    );
    RAISE EXCEPTION 'Expected Markdown page_count constraint to reject a value';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END
$$;

ROLLBACK;
