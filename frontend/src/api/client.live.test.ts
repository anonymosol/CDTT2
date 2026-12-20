import { describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../mocks/server';
import { api } from './client';

vi.mock('./models', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./models')>()),
  isDemo: false,
}));

const game = {
  id: 'co-ca-ngua',
  name: 'Cờ Cá Ngựa',
  minPlayers: 2,
  maxPlayers: 4,
  minPlayTime: 15,
  maxPlayTime: 45,
  weight: 1,
  genres: ['dice;family;children'],
  description: 'Game gia đình',
  sourceUrl: 'https://example.com/game',
};

describe('Frontend against the live API contract', () => {
  it('sends search, filters and pagination to the backend catalog endpoint', async () => {
    let search: URLSearchParams | undefined;
    server.use(
      http.get('*/api/games', ({ request }) => {
        search = new URL(request.url).searchParams;
        return HttpResponse.json({
          items: [{ ...game, id: '6', genres: ['dice', 'family', 'children'] }],
          total: 7,
          page: 2,
          pageSize: 6,
        });
      }),
    );

    const result = await api.games({
      players: 4,
      time: 45,
      weight: 2,
      q: 'co ca ngua',
      genre: 'family',
      page: 2,
    });

    expect(Object.fromEntries(search ?? [])).toEqual({
      players: '4',
      maxDuration: '45',
      maxWeight: '2',
      genre: 'family',
      q: 'co ca ngua',
      page: '2',
      pageSize: '6',
    });
    expect(result).toMatchObject({
      items: [{ id: '6', genres: ['dice', 'family', 'children'] }],
      total: 7,
      page: 2,
      pageSize: 6,
    });
  });

  it('uses catalog metadata when the detail endpoint returns 404', async () => {
    server.use(
      http.get('*/api/games/:id', () => new HttpResponse(null, { status: 404 })),
      http.get('*/api/games', () => HttpResponse.json({
        items: [game],
        total: 1,
        page: 1,
        pageSize: 100,
      })),
    );

    await expect(api.game(game.id)).resolves.toMatchObject({ id: game.id, maxPlayTime: 45 });
    await expect(api.game('missing')).rejects.toMatchObject({ status: 404 });
  });

  it('removes a shelf record through the account API', async () => {
    const deleted = vi.fn();
    server.use(
      http.delete('*/api/me/games/:gameId', ({ params }) => {
        deleted(params.gameId);
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await expect(api.removeFromShelf('co-ca-ngua')).resolves.toBeUndefined();
    expect(deleted).toHaveBeenCalledExactlyOnceWith('co-ca-ngua');
  });

  it('requires consent, sends the live request and excludes IDs without sending the shelf', async () => {
    const received = vi.fn();
    server.use(
      http.post('*/api/recommend', async ({ request }) => {
        received(await request.json());
        return HttpResponse.json({
          preferences: { players: 4 },
          items: [
            { ...game, reason: 'Supports four players.' },
            { ...game, id: 'excluded', reason: 'Already played.' },
          ],
        });
      }),
    );

    await expect(api.recommend('4 người', [])).rejects.toMatchObject({
      status: 400,
      message: expect.stringMatching(/đồng ý/i),
    });
    expect(received).not.toHaveBeenCalled();
    const result = await api.recommend('4 người', ['excluded'], undefined, true);
    expect(result).toMatchObject({
      mode: 'live',
      items: [{ game: { id: game.id }, reason: 'Supports four players.' }],
    });
    expect(received).toHaveBeenCalledExactlyOnceWith({
      prompt: '4 người',
      privacyConsent: true,
    });
  });

  it('identifies PostgreSQL as the source for live recommendations', async () => {
    server.use(
      http.post('*/api/recommend', () => HttpResponse.json({
        preferences: { players: 4 },
        items: [{ ...game, reason: 'Supports four players.' }],
      })),
    );

    const result = await api.recommend('4 người', [], undefined, true);

    expect(result.interpretation).toContain('Game được truy vấn từ danh mục PostgreSQL.');
  });

  it('reads nested backend errors and the rate-limit retry header', async () => {
    server.use(
      http.post('*/api/recommend', () =>
        HttpResponse.json(
          { error: { message: 'Too many requests.' } },
          { status: 429, headers: { 'Retry-After': '30' } },
        ),
      ),
    );
    await expect(api.recommend('4 người', [], undefined, true)).rejects.toMatchObject({
      status: 429,
      message: 'Too many requests.',
      retryAfter: 30,
    });
  });
});
