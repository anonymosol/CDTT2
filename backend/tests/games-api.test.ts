import { strict as assert } from 'node:assert';
import { describe, it } from 'vitest';
import { createApp } from '../src/app';
import type {
  CatalogGame,
  GameCatalogFilters,
  GameCatalogPage,
  GameCatalogRepository,
} from '../src/db/gameCatalogRepository';

const game: CatalogGame = {
  id: 'short-game',
  name: 'Short Game',
  minPlayers: 2,
  maxPlayers: 4,
  minPlayTime: null,
  maxPlayTime: null,
  weight: 1.5,
  genres: ['party'],
  description: 'A short catalog fixture.',
  sourceUrl: 'https://example.com/short-game',
};

async function request(
  path: string,
  catalog: GameCatalogRepository,
) {
  const server = createApp(undefined, undefined, undefined, catalog).listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Unable to determine test server address');
    }

    const response = await fetch(`http://127.0.0.1:${address.port}${path}`);
    return {
      status: response.status,
      body: await response.json() as Record<string, unknown>,
      headers: response.headers,
    };
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

function createCatalog() {
  let receivedFilters: GameCatalogFilters | undefined;
  const page: GameCatalogPage = { items: [game], total: 9, page: 2, pageSize: 4 };
  const repository: GameCatalogRepository = {
    async list(filters) {
      receivedFilters = filters;
      return { ...page, page: filters.page, pageSize: filters.pageSize };
    },
    async listGenres() {
      return ['party'];
    },
    async findById(id) {
      return id === game.id ? game : null;
    },
  };
  return { repository, getFilters: () => receivedFilters };
}

describe('GET /api/games', () => {
  it('passes filters and pagination to the catalog repository', async () => {
    const catalog = createCatalog();
    const response = await request(
      '/api/games?q=short&players=3&maxDuration=45&genre=party&maxWeight=2&page=2&pageSize=4',
      catalog.repository,
    );

    assert.equal(response.status, 200);
    assert.deepEqual(catalog.getFilters(), {
      q: 'short',
      players: 3,
      maxDuration: 45,
      genre: 'party',
      maxWeight: 2,
      page: 2,
      pageSize: 4,
    });
    assert.deepEqual(response.body, {
      items: [game],
      total: 9,
      page: 2,
      pageSize: 4,
    });
    assert.equal(response.headers.get('X-Total-Count'), '9');
    assert.equal(response.headers.get('X-Page-Size'), '4');
  });

  it('uses the default pagination values and rejects invalid query parameters', async () => {
    const catalog = createCatalog();
    const response = await request('/api/games', catalog.repository);
    assert.equal(response.status, 200);
    assert.deepEqual(catalog.getFilters(), { page: 1, pageSize: 6 });

    const invalid = await request('/api/games?page=0&pageSize=101', catalog.repository);
    assert.equal(invalid.status, 400);
  });

  it('returns a published game by ID and a not-found response for missing games', async () => {
    const catalog = createCatalog();
    const response = await request('/api/games/short-game', catalog.repository);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, game);

    const missing = await request('/api/games/missing-game', catalog.repository);
    assert.equal(missing.status, 404);
  });
});
