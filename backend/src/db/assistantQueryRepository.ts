import type { Pool, QueryResultRow } from 'pg';
import { dbPool } from './pool';
import type { BuiltDatabaseQuery } from '../ai/database/queryPlan';

export interface AssistantQueryRepository {
  execute(query: BuiltDatabaseQuery): Promise<Record<string, unknown>[]>;
}

export class PgAssistantQueryRepository implements AssistantQueryRepository {
  constructor(private readonly pool: Pick<Pool, 'connect'> = dbPool) {}

  async execute(query: BuiltDatabaseQuery): Promise<Record<string, unknown>[]> {
    const client = await this.pool.connect();
    let releaseError: Error | undefined;
    try {
      await client.query('BEGIN READ ONLY');
      await client.query('SET LOCAL ROLE boardgame_assistant_reader');
      await client.query("SET LOCAL statement_timeout = '3000ms'");
      const result = await client.query<QueryResultRow>(query.text, query.values);
      await client.query('COMMIT');
      return result.rows;
    } catch (error) {
      releaseError = error instanceof Error ? error : new Error('Database assistant query failed.');
      throw error;
    } finally {
      client.release(releaseError);
    }
  }
}
