import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/env';
import { dbPool } from '../src/db/pool';
import { PgRulesRepository } from '../src/db/ruleRepository';

const enabled = process.env.RUN_DB_INTEGRATION === 'true';

describe.skipIf(!enabled)('PostgreSQL RAG repository integration', () => {
  afterAll(async () => {
    await dbPool.end();
  });

  it('retrieves only active game-scoped chunks through FTS and pgvector', async () => {
    const client = await dbPool.connect();
    const gameId = `rag-smoke-${randomUUID().replace(/-/g, '')}`;
    const otherGameId = `rag-other-${randomUUID().replace(/-/g, '')}`;
    const documentId = randomUUID();
    const chunkId = randomUUID();
    const otherDocumentId = randomUUID();
    const otherChunkId = randomUUID();
    const repository = new PgRulesRepository(client);
    const vector = Array(env.EMBED_DIM).fill(0);
    vector[0] = 1;
    const serializedVector = `[${vector.join(',')}]`;

    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO games (
           id, name, min_players, max_players, min_play_time, max_play_time,
           weight, genres, description, source_url
         )
         VALUES ($1, 'RAG smoke test', 2, 2, 10, 10, 1, '{}', '', 'https://example.test/rag')`,
        [gameId],
      );
      await client.query(
        `INSERT INTO rule_documents (
           id, game_id, document_key, document_version, file_name, source_format,
           file_sha256, source_url, source_license, source_checked_on,
           status, is_active, ingested_at
         )
         VALUES (
           $1, $2, 'smoke', 1, 'smoke.md', 'markdown', repeat('a', 64),
           'https://example.test/rules', 'test fixture', DATE '2026-12-12',
           'ingested', true, now()
         )`,
        [documentId, gameId],
      );
      await client.query(
        `INSERT INTO rule_chunks (
           id, game_id, rule_document_id, chunk_key, chunk_index, section,
           section_title, content, content_sha256, embedding,
           embedding_model, embedding_dimensions
         )
         VALUES (
           $1, $2, $3, 'smoke-0', 0, '1', '1 Test rule',
           'The two is highest in this temporary rules chunk.',
           repeat('b', 64), $4::vector, $5, $6
         )`,
        [chunkId, gameId, documentId, serializedVector, env.LLM_MODEL_EMBED, env.EMBED_DIM],
      );
      await client.query(
        `INSERT INTO games (
           id, name, min_players, max_players, min_play_time, max_play_time,
           weight, genres, description, source_url
         )
         VALUES ($1, 'Other game', 2, 2, 10, 10, 1, '{}', '', 'https://example.test/other')`,
        [otherGameId],
      );
      await client.query(
        `INSERT INTO rule_documents (
           id, game_id, document_key, document_version, file_name, source_format,
           file_sha256, source_url, source_license, source_checked_on,
           status, is_active, ingested_at
         )
         VALUES (
           $1, $2, 'smoke', 1, 'other.md', 'markdown', repeat('c', 64),
           'https://example.test/other-rules', 'test fixture', DATE '2026-12-12',
           'ingested', true, now()
         )`,
        [otherDocumentId, otherGameId],
      );
      await client.query(
        `INSERT INTO rule_chunks (
           id, game_id, rule_document_id, chunk_key, chunk_index, section,
           section_title, content, content_sha256, embedding,
           embedding_model, embedding_dimensions
         )
         VALUES (
           $1, $2, $3, 'other-0', 0, '1', '1 Test rule',
           'The two is highest in this temporary rules chunk.',
           repeat('d', 64), $4::vector, $5, $6
         )`,
        [otherChunkId, otherGameId, otherDocumentId, serializedVector, env.LLM_MODEL_EMBED, env.EMBED_DIM],
      );

      expect(await repository.getPublishedGame(gameId)).toEqual({
        id: gameId,
        name: 'RAG smoke test',
      });
      expect(await repository.hasActiveRules(gameId)).toBe(true);
      expect((await repository.searchLexical(gameId, 'two highest', 20)).map((item) => item.id))
        .toEqual([chunkId]);
      expect((await repository.searchVector(gameId, vector, 20)).map((item) => item.id))
        .toEqual([chunkId]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});
