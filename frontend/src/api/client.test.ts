import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, errorMessage } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API client', () => {
  it('encodes catalog filters and parses the response', async () => {
    let requestedUrl = '';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = input instanceof Request ? input.url : String(input);
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'X-Total-Count': '0', 'X-Page-Size': '6' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.games({ players: 4, time: 60, genre: 'strategy' });

    const query = new URL(requestedUrl).searchParams;
    expect(query.get('players')).toBe('4');
    expect(query.get('time')).toBe('60');
    expect(query.get('genre')).toBe('strategy');
  });

  it('surfaces provider errors to the caller', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Recommendations are unavailable.' }), {
          status: 503,
        }),
      ),
    );

    await expect(api.recommend('A short game for four', [])).rejects.toThrow(
      'Recommendations are unavailable.',
    );
  });

  it('gives a useful message when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const result = api.games().catch((error: unknown) => errorMessage(error));
    await expect(result).resolves.toBe('Không kết nối được dịch vụ. Kiểm tra mạng rồi thử lại nhé.');
  });
});
