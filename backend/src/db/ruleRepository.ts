import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { CatalogGame } from './gameCatalogRepository';
import type { RuleChunk, RuleGame } from '../ai/rag/types';
import type { MarkdownChunk } from '../ai/rag/chunkMarkdown';
import { env } from '../config/env';
import { dbPool } from './pool';

type RuleChunkRow = {
  id: string;
  gameId: string;
  content: string;
  section: string;
  sectionTitle: string;
  page: number | null;
  source: string;
  sourceUrl: string;
  documentVersion: number;
};

function mapChunk(row: RuleChunkRow): RuleChunk {
  return {
    ...row,
    documentVersion: Number(row.documentVersion),
  };
}

export interface RulesRepository {
  getPublishedGame(gameId: string): Promise<RuleGame | undefined>;
  hasActiveRules(gameId: string): Promise<boolean>;
  searchLexical(gameId: string, query: string, limit: number): Promise<RuleChunk[]>;
  searchVector(gameId: string, vector: number[], limit: number): Promise<RuleChunk[]>;
}

export class PgRulesRepository implements RulesRepository {
  constructor(private readonly pool: Pick<Pool, 'query'> = dbPool) {}

  async getPublishedGame(gameId: string): Promise<RuleGame | undefined> {
    const result = await this.pool.query<RuleGame>(
      `SELECT id, name
       FROM games
       WHERE id = $1 AND status = 'published'`,
      [gameId],
    );
    return result.rows[0];
  }

  async hasActiveRules(gameId: string): Promise<boolean> {
    const result = await this.pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM rule_documents
         WHERE game_id = $1 AND status = 'ingested' AND is_active = true
       ) AS exists`,
      [gameId],
    );
    return result.rows[0]?.exists ?? false;
  }

  async searchLexical(gameId: string, query: string, limit: number): Promise<RuleChunk[]> {
    const result = await this.pool.query<RuleChunkRow>(
      `SELECT c.id,
              c.game_id AS "gameId",
              c.content,
              c.section,
              c.section_title AS "sectionTitle",
              c.page,
              d.file_name AS source,
              d.source_url AS "sourceUrl",
              d.document_version AS "documentVersion"
       FROM rule_chunks c
       JOIN rule_documents d
         ON d.id = c.rule_document_id AND d.game_id = c.game_id
       WHERE c.game_id = $1
         AND d.status = 'ingested'
         AND d.is_active = true
         AND c.search_vector @@ websearch_to_tsquery('simple', $2)
       ORDER BY ts_rank_cd(c.search_vector, websearch_to_tsquery('simple', $2)) DESC, c.id
       LIMIT $3`,
      [gameId, query, limit],
    );
    return result.rows.map(mapChunk);
  }

  async searchVector(gameId: string, vector: number[], limit: number): Promise<RuleChunk[]> {
    const serializedVector = `[${vector.join(',')}]`;
    const result = await this.pool.query<RuleChunkRow>(
      `SELECT c.id,
              c.game_id AS "gameId",
              c.content,
              c.section,
              c.section_title AS "sectionTitle",
              c.page,
              d.file_name AS source,
              d.source_url AS "sourceUrl",
              d.document_version AS "documentVersion"
       FROM rule_chunks c
       JOIN rule_documents d
         ON d.id = c.rule_document_id AND d.game_id = c.game_id
       WHERE c.game_id = $1
         AND d.status = 'ingested'
         AND d.is_active = true
         AND c.embedding IS NOT NULL
         AND c.embedding_model = $3
         AND c.embedding_dimensions = $4
       ORDER BY c.embedding <=> $2::vector, c.id
       LIMIT $5`,
      [
        gameId,
        serializedVector,
        env.LLM_MODEL_EMBED,
        env.EMBED_DIM,
        limit,
      ],
    );
    return result.rows.map(mapChunk);
  }
}

export type StagedRuleDocument = {
  id: string;
  documentVersion: number;
  alreadyIngested: boolean;
  isActive: boolean;
};

export async function insertCatalogGameIfMissing(
  client: PoolClient,
  game: CatalogGame,
): Promise<void> {
  await client.query(
    `INSERT INTO games (
       id, name, min_players, max_players, min_play_time, max_play_time,
       weight, genres, description, source_url
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO NOTHING`,
    [
      game.id,
      game.name,
      game.minPlayers,
      game.maxPlayers,
      game.minPlayTime,
      game.maxPlayTime,
      game.weight,
      game.genres,
      game.description,
      game.sourceUrl,
    ],
  );
}

export async function createOrReuseStagingDocument(
  pool: Pool,
  game: CatalogGame,
  fileName: string,
  contentHash: string,
  sourceLicense: string,
  sourceCheckedOn: string,
  replace: boolean,
): Promise<StagedRuleDocument> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [
      game.id,
      'team-written-rules',
    ]);
    await insertCatalogGameIfMissing(client, game);

    const gameStatus = await client.query<{ status: string }>(
      'SELECT status FROM games WHERE id = $1',
      [game.id],
    );
    if (gameStatus.rows[0]?.status !== 'published') {
      throw new Error(`Game "${game.id}" is not published in the database.`);
    }

    const sameHash = await client.query<{
      id: string;
      document_version: number;
      status: string;
      is_active: boolean;
    }>(
      `SELECT id, document_version, status, is_active
       FROM rule_documents
       WHERE game_id = $1 AND document_key = $2 AND file_sha256 = $3
       FOR UPDATE`,
      [game.id, 'team-written-rules', contentHash],
    );
    const existing = sameHash.rows[0];
    if (existing?.status === 'ingested') {
      await client.query('COMMIT');
      return {
        id: existing.id,
        documentVersion: existing.document_version,
        alreadyIngested: true,
        isActive: existing.is_active,
      };
    }
    if (existing?.status === 'processing') {
      throw new Error('An ingestion for this game and file is already in progress.');
    }
    if (existing?.status === 'failed') {
      await client.query('DELETE FROM rule_chunks WHERE rule_document_id = $1', [existing.id]);
      await client.query(
        `UPDATE rule_documents
         SET status = 'processing', error_code = NULL, updated_at = now()
         WHERE id = $1`,
        [existing.id],
      );
      await client.query('COMMIT');
      return {
        id: existing.id,
        documentVersion: existing.document_version,
        alreadyIngested: false,
        isActive: false,
      };
    }

    const versions = await client.query<{ version: number; has_documents: boolean }>(
      `SELECT COALESCE(MAX(document_version), 0) AS version, count(*) > 0 AS has_documents
       FROM rule_documents
       WHERE game_id = $1 AND document_key = $2`,
      [game.id, 'team-written-rules'],
    );
    if (versions.rows[0].has_documents && !replace) {
      throw new Error('A prior rules version exists. Re-run with --replace to stage a new version.');
    }

    const documentVersion = Number(versions.rows[0].version) + 1;
    const documentId = randomUUID();
    await client.query(
      `INSERT INTO rule_documents (
         id, game_id, document_key, document_version, file_name, source_format,
         file_sha256, source_url, source_license, source_checked_on,
         status, is_active
       )
       VALUES ($1, $2, $3, $4, $5, 'markdown', $6, $7, $8, $9, 'processing', false)`,
      [
        documentId,
        game.id,
        'team-written-rules',
        documentVersion,
        fileName,
        contentHash,
        game.sourceUrl,
        sourceLicense,
        sourceCheckedOn,
      ],
    );
    await client.query('COMMIT');
    return {
      id: documentId,
      documentVersion,
      alreadyIngested: false,
      isActive: false,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function activateRuleDocument(
  pool: Pool,
  gameId: string,
  documentId: string,
  chunks: Array<MarkdownChunk & { id: string; embedding: number[]; contentHash: string }>,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const chunk of chunks) {
      await client.query(
        `INSERT INTO rule_chunks (
           id, game_id, rule_document_id, chunk_key, chunk_index, section,
           section_title, page, content, token_count, content_sha256,
           embedding, embedding_model, embedding_dimensions
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, NULL, $8, NULL, $9,
           $10::vector, $11, $12
         )`,
        [
          chunk.id,
          gameId,
          documentId,
          chunk.chunkKey,
          chunk.chunkIndex,
          chunk.section,
          chunk.sectionTitle,
          chunk.content,
          chunk.contentHash,
          `[${chunk.embedding.join(',')}]`,
          env.LLM_MODEL_EMBED,
          env.EMBED_DIM,
        ],
      );
    }
    await client.query(
      `UPDATE rule_documents
       SET is_active = false, updated_at = now()
       WHERE game_id = $1 AND document_key = $2 AND is_active = true`,
      [gameId, 'team-written-rules'],
    );
    const activated = await client.query(
      `UPDATE rule_documents
       SET status = 'ingested', is_active = true, error_code = NULL,
           ingested_at = now(), updated_at = now()
       WHERE id = $1 AND game_id = $2 AND status = 'processing'`,
      [documentId, gameId],
    );
    if (activated.rowCount !== 1) {
      throw new Error('Staged rules document could not be activated.');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function markRuleDocumentFailed(
  pool: Pool,
  documentId: string,
): Promise<void> {
  await pool.query(
    `UPDATE rule_documents
     SET status = 'failed', is_active = false, error_code = 'INGEST_FAILED',
         updated_at = now()
     WHERE id = $1 AND status = 'processing'`,
    [documentId],
  );
}
