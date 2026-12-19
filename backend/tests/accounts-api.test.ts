import { randomUUID } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { afterEach, describe, it } from 'vitest';
import { env } from '../src/config/env';
import { createApp } from '../src/app';
import type {
  AccountRepository,
  AccountUser,
  ShelfRecord,
} from '../src/db/accountRepository';

class MemoryAccountRepository implements AccountRepository {
  readonly users = new Map<string, AccountUser>();
  readonly sessions = new Map<string, string>();
  readonly shelves = new Map<string, Map<string, ShelfRecord>>();

  async createUserWithSession(input: {
    name: string;
    email: string;
    passwordHash: string;
    tokenHash: string;
  }): Promise<AccountUser> {
    if (this.users.has(input.email)) {
      throw Object.assign(new Error('duplicate email'), { code: '23505' });
    }
    const user: AccountUser = {
      id: randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      role: 'user',
    };
    this.users.set(user.email, user);
    this.sessions.set(input.tokenHash, user.id);
    return user;
  }

  async findUserByEmail(email: string): Promise<AccountUser | null> {
    return this.users.get(email) ?? null;
  }

  async updateLastLogin(): Promise<void> {}

  async createSession(userId: string, tokenHash: string): Promise<void> {
    this.sessions.set(tokenHash, userId);
  }

  async findSession(tokenHash: string): Promise<AccountUser | null> {
    const userId = this.sessions.get(tokenHash);
    return userId
      ? [...this.users.values()].find((user) => user.id === userId) ?? null
      : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async listGames(userId: string, status?: 'played' | 'owned' | 'wishlist' | 'disliked') {
    const records = [...(this.shelves.get(userId)?.values() ?? [])];
    if (!status) return records;
    const field = status === 'played'
      ? 'played'
      : status === 'owned'
        ? 'owned'
        : status;
    return records.filter((record) => record[field]);
  }

  async saveGame(userId: string, record: ShelfRecord): Promise<ShelfRecord> {
    const shelf = this.shelves.get(userId) ?? new Map<string, ShelfRecord>();
    shelf.set(record.gameId, record);
    this.shelves.set(userId, shelf);
    return record;
  }

  async deleteGame(userId: string, gameId: string): Promise<void> {
    this.shelves.get(userId)?.delete(gameId);
  }

  async mergeGames(userId: string, records: ShelfRecord[]): Promise<ShelfRecord[]> {
    for (const record of records) await this.saveGame(userId, record);
    return this.listGames(userId);
  }
}

const origin = env.FRONTEND_ORIGIN[0];
if (!origin) throw new Error('Test frontend origin is not configured.');

async function startServer(repository = new MemoryAccountRepository()) {
  const server = createApp(undefined, undefined, repository).listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Unable to start test server.');
  return {
    repository,
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

async function send(
  url: string,
  path: string,
  method: string,
  body?: unknown,
  cookie?: string,
  requestOrigin = origin,
) {
  return fetch(`${url}${path}`, {
    method,
    headers: {
      Origin: requestOrigin,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function sessionCookie(response: Response): string {
  const value = response.headers.get('set-cookie') ?? '';
  const token = /(?:^|;\s*)session=([0-9a-f]{64})/.exec(value)?.[1];
  if (!token) throw new Error('The response did not set a session cookie.');
  return `session=${token}`;
}

describe('account authentication and permissions', () => {
  const servers: Awaited<ReturnType<typeof startServer>>[] = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.close()));
  });

  it('registers a user with a hashed password and an HttpOnly session cookie', async () => {
    const server = await startServer();
    servers.push(server);
    const response = await send(server.url, '/api/auth/register', 'POST', {
      name: 'Boardgame User',
      email: 'Player@Example.com',
      password: 'a-secure-password',
    });

    assert.equal(response.status, 201);
    assert.match(response.headers.get('set-cookie') ?? '', /HttpOnly/);
    assert.match(response.headers.get('set-cookie') ?? '', /SameSite=Lax/);
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    const user = await response.json() as Record<string, unknown>;
    assert.equal(user.email, 'player@example.com');
    assert.equal(user.role, 'user');
    assert.equal('passwordHash' in user, false);

    const stored = server.repository.users.get('player@example.com');
    assert.ok(stored?.passwordHash);
    assert.notEqual(stored?.passwordHash, 'a-secure-password');
    assert.equal(server.repository.sessions.size, 1);
  });

  it('uses the cookie session for the current user and isolates each game shelf', async () => {
    const server = await startServer();
    servers.push(server);
    const first = await send(server.url, '/api/auth/register', 'POST', {
      name: 'First User',
      email: 'first@example.com',
      password: 'a-secure-password',
    });
    const firstCookie = sessionCookie(first);
    const firstUser = await first.json() as { id: string };
    const second = await send(server.url, '/api/auth/register', 'POST', {
      name: 'Second User',
      email: 'second@example.com',
      password: 'another-secure-password',
    });
    const secondCookie = sessionCookie(second);

    const saved = await send(server.url, '/api/me/games/catan', 'PUT', {
      gameId: 'catan',
      played: true,
      owned: false,
      wishlist: false,
      disliked: false,
      rating: 5,
      notes: '',
    }, firstCookie);
    assert.equal(saved.status, 200);

    const ownShelf = await send(server.url, '/api/me/games', 'GET', undefined, firstCookie);
    const otherShelf = await send(server.url, '/api/me/games', 'GET', undefined, secondCookie);
    assert.equal((await ownShelf.json() as ShelfRecord[]).length, 1);
    assert.deepEqual(await otherShelf.json(), []);

    const currentUser = await send(server.url, '/api/me', 'GET', undefined, firstCookie);
    assert.equal((await currentUser.json() as { id: string }).id, firstUser.id);

    const deleted = await send(server.url, '/api/me/games/catan', 'DELETE', undefined, firstCookie);
    assert.equal(deleted.status, 204);
    const emptyShelf = await send(server.url, '/api/me/games', 'GET', undefined, firstCookie);
    assert.deepEqual(await emptyShelf.json(), []);
  });

  it('rejects invalid credentials, foreign origins, and non-admin access', async () => {
    const server = await startServer();
    servers.push(server);
    const badOrigin = await send(server.url, '/api/auth/register', 'POST', {
      name: 'Rejected',
      email: 'rejected@example.com',
      password: 'a-secure-password',
    }, undefined, 'https://attacker.example');
    assert.equal(badOrigin.status, 403);
    assert.equal(server.repository.users.size, 0);

    const registration = await send(server.url, '/api/auth/register', 'POST', {
      name: 'Regular User',
      email: 'regular@example.com',
      password: 'a-secure-password',
    });
    const cookie = sessionCookie(registration);
    const invalidLogin = await send(server.url, '/api/auth/login', 'POST', {
      email: 'regular@example.com',
      password: 'incorrect-password',
    });
    assert.equal(invalidLogin.status, 401);

    const adminAccess = await send(server.url, '/api/admin/access', 'GET', undefined, cookie);
    assert.equal(adminAccess.status, 403);

    const loggedOut = await send(server.url, '/api/auth/logout', 'POST', undefined, cookie);
    assert.equal(loggedOut.status, 204);
    const afterLogout = await send(server.url, '/api/me', 'GET', undefined, cookie);
    assert.equal(afterLogout.status, 401);
  });
});
