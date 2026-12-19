import { strict as assert } from 'node:assert';
import { describe, it } from 'vitest';
import { createApp } from '../src/app';
import type {
  CatalogGame,
  GameCatalogFilters,
  GameCatalogPage,
  GameCatalogRepository,
} from '../src/db/gameCatalogRepository';
import type { RecommendationParser } from '../src/routes/recommend';
import { parseGamesCsv, type Game } from '../src/services/gameCatalog';

const catalog: Game[] = [
  {
    id: 'short-strategy',
    name: 'Short Strategy',
    minPlayers: 2,
    maxPlayers: 4,
    minPlayTime: 20,
    maxPlayTime: 40,
    weight: 2,
    genres: ['strategy'],
    description: 'A test catalog entry.',
    sourceUrl: 'https://example.com/short-strategy',
  },
  {
    id: 'long-party',
    name: 'Long Party',
    minPlayers: 3,
    maxPlayers: 8,
    minPlayTime: 60,
    maxPlayTime: 90,
    weight: 1,
    genres: ['party'],
    description: 'A second test catalog entry.',
    sourceUrl: 'https://example.com/long-party',
  },
  {
    id: 'quick-game',
    name: 'Quick Game',
    minPlayers: 2,
    maxPlayers: 5,
    minPlayTime: 10,
    maxPlayTime: 25,
    weight: 1,
    genres: ['party'],
    description: 'A quick test catalog entry.',
    sourceUrl: 'https://example.com/quick-game',
  },
];

function createMemoryCatalog(games: CatalogGame[]) {
  let receivedFilters: GameCatalogFilters | undefined;
  const repository: GameCatalogRepository = {
    async list(filters) {
      receivedFilters = filters;
      const requestedGenres = new Set(
        (Array.isArray(filters.genre) ? filters.genre : [filters.genre])
          .filter((genre): genre is string => genre !== undefined)
          .map((genre) => genre.toLowerCase()),
      );
      const matches = games.filter((game) =>
        (filters.players === undefined ||
          game.minPlayers <= filters.players &&
          game.maxPlayers !== null &&
          game.maxPlayers >= filters.players) &&
        (filters.maxDuration === undefined ||
          game.maxPlayTime !== null &&
          game.maxPlayTime <= filters.maxDuration) &&
        (filters.maxWeight === undefined || game.weight <= filters.maxWeight) &&
        (requestedGenres.size === 0 ||
          game.genres.some((genre) => requestedGenres.has(genre.toLowerCase()))),
      );
      const offset = (filters.page - 1) * filters.pageSize;
      const page: GameCatalogPage = {
        items: matches.slice(offset, offset + filters.pageSize),
        total: matches.length,
        page: filters.page,
        pageSize: filters.pageSize,
      };
      return page;
    },
    async listGenres() {
      return [...new Set(games.flatMap((game) => game.genres))].sort();
    },
    async findById(id) {
      return games.find((game) => game.id === id) ?? null;
    },
  };
  return { repository, getFilters: () => receivedFilters };
}

const catalogGames: CatalogGame[] = catalog.map((game) => ({
  ...game,
  minPlayTime: game.minPlayTime,
  maxPlayTime: game.maxPlayTime,
}));

async function post(
  path: string,
  body: unknown,
  database = createMemoryCatalog(catalogGames),
  parsePrompt?: RecommendationParser,
) {
  const server = createApp(undefined, undefined, undefined, database.repository, parsePrompt).listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Unable to determine test server address');
    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

describe('game catalog', () => {
  it.each([';', '|'])('parses quoted CSV fields and splits genres on %s', (separator) => {
    const csv = [
      'id,name,players_min,players_max,play_time_min,play_time_max,weight,genres,description,source_url',
      `a,"Game, One",2,4,20,40,2,strategy${separator}family,"A ""quoted"" description",https://example.com/a`,
    ].join('\n');

    const [game] = parseGamesCsv(csv);
    assert.equal(game.name, 'Game, One');
    assert.deepEqual(game.genres, ['strategy', 'family']);
    assert.equal(game.description, 'A "quoted" description');
  });

  it('parses the semicolon genre separator used by the catalog data', () => {
    const csv = [
      'id,name,players_min,players_max,play_time_min,play_time_max,weight,genres,description,source_url',
      'a,Game,2,4,20,40,2,card;family,Description,https://example.com/a',
    ].join('\n');

    const [game] = parseGamesCsv(csv);
    assert.deepEqual(game.genres, ['card', 'family']);
  });

  it('accepts line breaks inside quoted descriptions', () => {
    const csv = [
      'id,name,players_min,players_max,play_time_min,play_time_max,weight,genres,description,source_url',
      'a,Game,2,4,20,40,2,strategy,"First line',
      'second line",https://example.com/a',
    ].join('\n');

    const [game] = parseGamesCsv(csv);
    assert.equal(game.description, 'First line\nsecond line');
  });

  it('rejects invalid source URLs rather than silently accepting bad metadata', () => {
    const csv = [
      'id,name,players_min,players_max,play_time_min,play_time_max,weight,genres,description,source_url',
      'a,Game,2,4,20,40,2,strategy,Description,not-a-url',
    ].join('\n');

    assert.throws(() => parseGamesCsv(csv), /Invalid game catalog row/);
  });

  it('rejects executable URL schemes in catalog source links', () => {
    const csv = [
      'id,name,players_min,players_max,play_time_min,play_time_max,weight,genres,description,source_url',
      'a,Game,2,4,20,40,2,strategy,Description,javascript:alert(1)',
    ].join('\n');

    assert.throws(() => parseGamesCsv(csv), /Invalid game catalog row/);
  });

  it('rejects duplicate catalog IDs', () => {
    const csv = [
      'id,name,players_min,players_max,play_time_min,play_time_max,weight,genres,description,source_url',
      'a,Game One,2,4,20,40,2,strategy,Description,https://example.com/a',
      'a,Game Two,2,4,20,40,2,strategy,Description,https://example.com/b',
    ].join('\n');

    assert.throws(() => parseGamesCsv(csv), /duplicate game ID/i);
  });

  it('hard-filters recommendation candidates and caps results', async () => {
    const response = await post('/api/recommend', {
      preferences: { players: 4, maxDuration: 45, genres: ['STRATEGY'] },
      limit: 1,
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.preferences, {
      players: 4,
      maxDuration: 45,
      genres: ['STRATEGY'],
    });
    const items = response.body.items as Array<Record<string, unknown>>;
    assert.equal(items.length, 1);
    assert.equal(items[0].id, 'short-strategy');
    assert.equal(typeof items[0].reason, 'string');
  });

  it('excludes games whose maximum play time exceeds the requested limit', async () => {
    const response = await post('/api/recommend', {
      preferences: { players: 4, maxDuration: 30 },
    });

    assert.equal(response.status, 200);
    const items = response.body.items as Array<Record<string, unknown>>;
    assert.deepEqual(items.map((item) => item.id), ['quick-game']);
  });

  it('requires explicit consent before sending natural-language preferences to Gemini', async () => {
    const response = await post('/api/recommend', { prompt: 'A game for four people' });

    assert.equal(response.status, 400);
    const error = response.body.error as Record<string, unknown>;
    assert.equal(error.code, 'INVALID_REQUEST');
  });

  it('returns a validation error for unsupported recommendation limits', async () => {
    const response = await post('/api/recommend', {
      preferences: { players: 4 },
      limit: 6,
    });

    assert.equal(response.status, 400);
    const error = response.body.error as Record<string, unknown>;
    assert.equal(error.code, 'INVALID_REQUEST');
  });

  it('parses natural language against the database genre vocabulary and returns database games', async () => {
    const databaseGame: CatalogGame = {
      id: 'database-only-cooperative',
      name: 'Database Cooperative Game',
      minPlayers: 2,
      maxPlayers: 6,
      minPlayTime: 20,
      maxPlayTime: 30,
      weight: 1.5,
      genres: ['cooperative', 'family'],
      description: 'Stored only in the PostgreSQL catalog.',
      sourceUrl: 'https://example.com/database-cooperative',
    };
    const database = createMemoryCatalog([databaseGame]);
    let parsedPrompt = '';
    let parsedGenres: string[] = [];
    const parsePrompt: RecommendationParser = async (prompt, availableGenres) => {
      parsedPrompt = prompt;
      parsedGenres = availableGenres;
      return { players: 4, maxDuration: 30, genres: ['cooperative'] };
    };

    const response = await post(
      '/api/recommend',
      {
        prompt: 'Game hợp tác cho 4 người, khoảng 30 phút',
        privacyConsent: true,
      },
      database,
      parsePrompt,
    );

    assert.equal(response.status, 200);
    assert.equal(parsedPrompt, 'Game hợp tác cho 4 người, khoảng 30 phút');
    assert.deepEqual(parsedGenres, ['cooperative', 'family']);
    assert.deepEqual(database.getFilters(), {
      players: 4,
      maxDuration: 30,
      genre: ['cooperative'],
      maxWeight: undefined,
      page: 1,
      pageSize: 100,
    });
    const items = response.body.items as Array<Record<string, unknown>>;
    assert.equal(items.length, 1);
    assert.equal(items[0].id, 'database-only-cooperative');
    assert.equal(items[0].sourceUrl, 'https://example.com/database-cooperative');
  });
});
