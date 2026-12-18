import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, errorMessage } from './client';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('API client', () => {
  it('encodes catalog filters and parses the response', async () => {
    let requestedUrl = '';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = input instanceof Request ? input.url : String(input);
      return new Response(JSON.stringify({ items: [], total: 0, page: 1, pageSize: 6 }), {
        status: 200,
        headers: { 'X-Total-Count': '0', 'X-Page-Size': '6' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.games({ players: 4, time: 60, genre: 'strategy' });

    const query = new URL(requestedUrl).searchParams;
    expect(query.get('players')).toBe('4');
    expect(query.get('maxDuration')).toBe('60');
    expect(query.get('page')).toBe('1');
    expect(query.get('pageSize')).toBe('6');
    expect(query.get('genre')).toBe('strategy');
  });

  it('surfaces provider errors to the caller', async () => {
    vi.stubEnv('VITE_API_MODE', 'demo');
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

  it('uses the live recommendation contract and filters excluded games locally', async () => {
    vi.stubEnv('VITE_API_MODE', 'live');
    let requestBody: unknown;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
        preferences: { players: 4, maxDuration: 30, genres: ['co-op'] },
        items: [
          {
            id: 'already-played',
            name: 'Already Played',
            minPlayers: 2,
            maxPlayers: 4,
            minPlayTime: 10,
            maxPlayTime: 20,
            weight: 1,
            genres: ['co-op'],
            description: 'Excluded locally.',
            sourceUrl: 'https://example.com/played',
            reason: 'Supports four players.',
          },
          {
            id: 'new-game',
            name: 'New Game',
            minPlayers: 2,
            maxPlayers: 4,
            minPlayTime: 10,
            maxPlayTime: 30,
            weight: 1,
            genres: ['co-op'],
            description: 'A new game.',
            sourceUrl: 'https://example.com/new',
            reason: 'Matches the group.',
          },
        ],
      }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.recommend(
      '4 người, tối đa 30 phút, thích hợp tác',
      ['already-played'],
      undefined,
      true,
    );

    expect(requestBody).toEqual({
      prompt: '4 người, tối đa 30 phút, thích hợp tác',
      privacyConsent: true,
    });
    expect(result.items.map((item) => item.game.id)).toEqual(['new-game']);
    expect(result.mode).toBe('live');
    expect(result.interpretation).toMatch(/lọc trên thiết bị/);
  });

  it('does not send a live recommendation prompt without consent', async () => {
    vi.stubEnv('VITE_API_MODE', 'live');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.recommend('A short game for four', [], undefined, false))
      .rejects.toThrow('Đồng ý gửi mô tả buổi chơi');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends explicit rules consent and validates the backend citation contract', async () => {
    let requestBody: unknown;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : undefined;
      requestBody = JSON.parse(String(init?.body ?? request?.body));
      return new Response(JSON.stringify({
        found: true,
        answer: 'Quân 2 là quân cao nhất.',
        citations: [{
          chunkId: '39b4a56e-e134-4562-822f-4dc86013a5b1',
          gameId: 'ti-len',
          source: 'ti-len.md',
          sourceUrl: 'https://example.com/ti-len',
          section: '4.1',
          sectionTitle: '4.1 Thứ tự quân bài',
          page: null,
          snippet: 'Quân 2 là quân cao nhất.',
          documentVersion: 1,
        }],
        reasonCode: null,
      }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.askRules({
      gameId: 'ti-len',
      question: 'Quân nào cao nhất?',
      privacyConsent: true,
    });

    expect(requestBody).toMatchObject({ privacyConsent: true, gameId: 'ti-len' });
    expect(result.citations[0]?.sectionTitle).toBe('4.1 Thứ tự quân bài');
  });

  it('rejects malformed rules responses rather than silently accepting them', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ found: true, answer: 'Có', citations: [] }), { status: 200 }),
    ));

    await expect(api.askRules({
      gameId: 'ti-len',
      question: 'Có không?',
      privacyConsent: true,
    })).rejects.toThrow('Câu trả lời luật trả về chưa đúng định dạng.');
  });

  it('gives a useful message when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const result = api.games().catch((error: unknown) => errorMessage(error));
    await expect(result).resolves.toBe('Không kết nối được dịch vụ. Kiểm tra mạng rồi thử lại nhé.');
  });
});
