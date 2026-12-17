import { strict as assert } from 'node:assert';
import { describe, it } from 'vitest';
import { createApp } from '../src/app';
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

async function post(path: string, body: unknown) {
  const server = createApp(catalog).listen(0);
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

  it('requires explicit consent before sending natural-language preferences to OpenAI', async () => {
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

  it('abstains from rules answers when no permitted documents are installed', async () => {
    const response = await post('/api/rules/ask', {
      gameId: 'unknown-game',
      question: 'How does the first turn work?',
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.found, false);
    assert.deepEqual(response.body.citations, []);
  });
});
