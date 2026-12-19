import type { QueryResultRow, Pool } from 'pg';
import { dbPool } from './pool';

export type GameCatalogFilters = {
  q?: string;
  players?: number;
  maxDuration?: number;
  genre?: string | string[];
  maxWeight?: number;
  page: number;
  pageSize: number;
};

export type CatalogGame = {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number | null;
  minPlayTime: number | null;
  maxPlayTime: number | null;
  weight: number;
  genres: string[];
  description: string;
  sourceUrl: string;
};

export type GameCatalogPage = {
  items: CatalogGame[];
  total: number;
  page: number;
  pageSize: number;
};

export interface GameCatalogRepository {
  list(filters: GameCatalogFilters): Promise<GameCatalogPage>;
  listGenres(): Promise<string[]>;
  findById(id: string): Promise<CatalogGame | null>;
}

type GameRow = QueryResultRow & {
  id: string;
  name: string;
  min_players: number;
  max_players: number | null;
  min_play_time: number | null;
  max_play_time: number | null;
  weight: string | number;
  genres: string[];
  description: string;
  source_url: string;
};

type CountRow = QueryResultRow & { total: number };

const gameColumns = `
  id, name, min_players, max_players, min_play_time, max_play_time,
  weight, genres, description, source_url
`;

function mapGame(row: GameRow): CatalogGame {
  return {
    id: row.id,
    name: row.name,
    minPlayers: row.min_players,
    maxPlayers: row.max_players,
    minPlayTime: row.min_play_time,
    maxPlayTime: row.max_play_time,
    weight: Number(row.weight),
    genres: row.genres,
    description: row.description,
    sourceUrl: row.source_url,
  };
}

function whereClause(filters: GameCatalogFilters) {
  const clauses = ["status = 'published'"];
  const values: unknown[] = [];
  const add = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };

  if (filters.q) {
    const search = add(filters.q);
    clauses.push(
      `(position(unaccent(lower(${search})) in unaccent(lower(name))) > 0
        OR position(unaccent(lower(${search})) in unaccent(lower(description))) > 0)`,
    );
  }
  if (filters.players !== undefined) {
    const players = add(filters.players);
    clauses.push(`min_players <= ${players} AND max_players >= ${players}`);
  }
  if (filters.maxDuration !== undefined) {
    clauses.push(`max_play_time <= ${add(filters.maxDuration)}`);
  }
  if (filters.genre) {
    const genres = (Array.isArray(filters.genre) ? filters.genre : [filters.genre])
      .map((genre) => genre.toLowerCase());
    const genre = add(genres);
    clauses.push(
      `EXISTS (SELECT 1 FROM unnest(genres) AS item(value) WHERE lower(item.value) = ANY(${genre}::text[]))`,
    );
  }
  if (filters.maxWeight !== undefined) {
    clauses.push(`weight <= ${add(filters.maxWeight)}`);
  }

  return { sql: clauses.join(' AND '), values };
}

export function createGameCatalogRepository(pool: Pool = dbPool): GameCatalogRepository {
  return {
    async list(filters) {
      const where = whereClause(filters);
      const count = await pool.query<CountRow>(
        `SELECT count(*)::int AS total FROM games WHERE ${where.sql}`,
        where.values,
      );
      const limitPosition = where.values.length + 1;
      const offsetPosition = where.values.length + 2;
      const rows = await pool.query<GameRow>(
        `SELECT ${gameColumns}
         FROM games
         WHERE ${where.sql}
         ORDER BY lower(name), id
         LIMIT $${limitPosition} OFFSET $${offsetPosition}`,
        [...where.values, filters.pageSize, (filters.page - 1) * filters.pageSize],
      );

      return {
        items: rows.rows.map(mapGame),
        total: count.rows[0]?.total ?? 0,
        page: filters.page,
        pageSize: filters.pageSize,
      };
    },

    async listGenres() {
      const result = await pool.query<QueryResultRow & { genre: string }>(
        `SELECT DISTINCT lower(tag.value) AS genre
         FROM games
         CROSS JOIN LATERAL unnest(genres) AS tag(value)
         WHERE status = 'published'
         ORDER BY genre`,
      );
      return result.rows.map((row) => row.genre);
    },

    async findById(id) {
      const result = await pool.query<GameRow>(
        `SELECT ${gameColumns}
         FROM games
         WHERE id = $1 AND status = 'published'`,
        [id],
      );
      return result.rows[0] ? mapGame(result.rows[0]) : null;
    },
  };
}

export const gameCatalogRepository = createGameCatalogRepository();
