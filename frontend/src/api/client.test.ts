import { afterEach, describe, expect, it, vi } from 'vitest';
import { getGames, recommend } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API client', () => {
  it('encodes catalog filters and parses the response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await getGames({ players: 4, maxDuration: 60, genres: ['strategy'] });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/games?players=4&maxDuration=60&genre=strategy');
  });

  it('surfaces provider errors to the caller', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Natural-language recommendations require configuration.' } }), {
        status: 503,
      }),
    ));

    await expect(recommend('A short game for four')).rejects.toThrow(
      'Natural-language recommendations require configuration.',
    );
  });

  it('gives a useful message when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await expect(getGames()).rejects.toThrow('Cannot reach the server');
  });
});
