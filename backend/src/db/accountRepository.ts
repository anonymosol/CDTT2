import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { ApiError } from '../errors';
import { dbPool } from './pool';

export type AccountRole = 'user' | 'admin';

export type AccountUser = {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  passwordHash: string | null;
};

export type PublicUser = Omit<AccountUser, 'passwordHash'>;

export type ShelfRecord = {
  gameId: string;
  played: boolean;
  owned: boolean;
  wishlist: boolean;
  disliked: boolean;
  rating: number | null;
  notes: string;
};

export interface AccountRepository {
  createUserWithSession(input: {
    name: string;
    email: string;
    passwordHash: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<AccountUser>;
  findUserByEmail(email: string): Promise<AccountUser | null>;
  updateLastLogin(userId: string): Promise<void>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSession(tokenHash: string): Promise<AccountUser | null>;
  deleteSession(tokenHash: string): Promise<void>;
  listGames(userId: string, status?: keyof typeof statusColumns): Promise<ShelfRecord[]>;
  saveGame(userId: string, record: ShelfRecord): Promise<ShelfRecord | null>;
  deleteGame(userId: string, gameId: string): Promise<void>;
  mergeGames(userId: string, records: ShelfRecord[]): Promise<ShelfRecord[]>;
}

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  password_hash: string | null;
};

type ShelfRow = {
  gameId: string;
  played: boolean;
  owned: boolean;
  wishlist: boolean;
  disliked: boolean;
  rating: number | null;
  notes: string | null;
};

const statusColumns = {
  played: 'has_played',
  owned: 'owns',
  wishlist: 'wishlist',
  disliked: 'disliked',
} as const;

function mapUser(row: UserRow): AccountUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role === 'admin' ? 'admin' : 'user',
    passwordHash: row.password_hash,
  };
}

function mapShelfRow(row: ShelfRow): ShelfRecord {
  return {
    gameId: row.gameId,
    played: row.played,
    owned: row.owned,
    wishlist: row.wishlist,
    disliked: row.disliked,
    rating: row.rating,
    notes: row.notes ?? '',
  };
}

async function selectShelf(client: PoolClient, userId: string): Promise<ShelfRecord[]> {
  const result = await client.query<ShelfRow>(
    `SELECT game_id AS "gameId", has_played AS played, owns AS owned,
            wishlist, disliked, rating, notes
     FROM user_games
     WHERE user_id = $1
     ORDER BY game_id`,
    [userId],
  );
  return result.rows.map(mapShelfRow);
}

export const accountRepository: AccountRepository = {
  async createUserWithSession({ name, email, passwordHash, tokenHash, expiresAt }) {
    const client = await dbPool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query<UserRow>(
        `INSERT INTO users (id, email, display_name, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id, display_name AS name, email, role, password_hash`,
        [randomUUID(), email, name, passwordHash],
      );
      const user = mapUser(result.rows[0]);
      await client.query(
        'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, user.id, expiresAt],
      );
      await client.query('COMMIT');
      return user;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async findUserByEmail(email) {
    const result = await dbPool.query<UserRow>(
      `SELECT id, display_name AS name, email, role, password_hash
       FROM users
       WHERE lower(email) = $1`,
      [email],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  },

  async updateLastLogin(userId) {
    await dbPool.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
  },

  async createSession(userId, tokenHash, expiresAt) {
    await dbPool.query('DELETE FROM auth_sessions WHERE expires_at <= now()');
    await dbPool.query(
      'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [tokenHash, userId, expiresAt],
    );
  },

  async findSession(tokenHash) {
    const result = await dbPool.query<UserRow>(
      `SELECT u.id, u.display_name AS name, u.email, u.role, u.password_hash
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash],
    );
    return result.rows[0] ? mapUser(result.rows[0]) : null;
  },

  async deleteSession(tokenHash) {
    await dbPool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [tokenHash]);
  },

  async listGames(userId, status) {
    const statusClause = status ? `AND ${statusColumns[status]} = true` : '';
    const result = await dbPool.query<ShelfRow>(
      `SELECT game_id AS "gameId", has_played AS played, owns AS owned,
              wishlist, disliked, rating, notes
       FROM user_games
       WHERE user_id = $1 ${statusClause}
       ORDER BY updated_at DESC, game_id`,
      [userId],
    );
    return result.rows.map(mapShelfRow);
  },

  async saveGame(userId, record) {
    const result = await dbPool.query<ShelfRow>(
      `INSERT INTO user_games
         (user_id, game_id, has_played, owns, wishlist, disliked, rating, notes)
       SELECT $1, g.id, $3, $4, $5, $6, $7, NULLIF($8, '')
       FROM games g
       WHERE g.id = $2 AND g.status = 'published'
       ON CONFLICT (user_id, game_id) DO UPDATE SET
         has_played = EXCLUDED.has_played,
         owns = EXCLUDED.owns,
         wishlist = EXCLUDED.wishlist,
         disliked = EXCLUDED.disliked,
         rating = EXCLUDED.rating,
         notes = EXCLUDED.notes,
         updated_at = now()
       RETURNING game_id AS "gameId", has_played AS played, owns AS owned,
                 wishlist, disliked, rating, notes`,
      [
        userId,
        record.gameId,
        record.played,
        record.owned,
        record.wishlist,
        record.disliked,
        record.rating,
        record.notes,
      ],
    );
    return result.rows[0] ? mapShelfRow(result.rows[0]) : null;
  },

  async deleteGame(userId, gameId) {
    await dbPool.query(
      'DELETE FROM user_games WHERE user_id = $1 AND game_id = $2',
      [userId, gameId],
    );
  },

  async mergeGames(userId, records) {
    const client = await dbPool.connect();
    try {
      await client.query('BEGIN');
      for (const record of records) {
        const result = await client.query(
          `INSERT INTO user_games
             (user_id, game_id, has_played, owns, wishlist, disliked, rating, notes)
           SELECT $1, g.id, $3, $4, $5, $6, $7, NULLIF($8, '')
           FROM games g
           WHERE g.id = $2 AND g.status = 'published'
           ON CONFLICT (user_id, game_id) DO UPDATE SET
             has_played = user_games.has_played OR EXCLUDED.has_played,
             owns = user_games.owns OR EXCLUDED.owns,
             wishlist = user_games.wishlist OR EXCLUDED.wishlist,
             disliked = user_games.disliked OR EXCLUDED.disliked,
             rating = COALESCE(user_games.rating, EXCLUDED.rating),
             notes = COALESCE(NULLIF(user_games.notes, ''), EXCLUDED.notes),
             updated_at = now()`,
          [
            userId,
            record.gameId,
            record.played,
            record.owned,
            record.wishlist,
            record.disliked,
            record.rating,
            record.notes,
          ],
        );
        if (result.rowCount !== 1) {
          throw new ApiError(400, 'INVALID_GAME', 'Kệ có boardgame không tồn tại hoặc chưa được phát hành.');
        }
      }
      const merged = await selectShelf(client, userId);
      await client.query('COMMIT');
      return merged;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },
};

export const shelfStatusColumns = statusColumns;
