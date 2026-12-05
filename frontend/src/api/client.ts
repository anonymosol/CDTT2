export type Game = {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  minPlayTime: number;
  maxPlayTime: number;
  weight: number;
  genres: string[];
  description: string;
  sourceUrl: string;
};

export type Preferences = {
  players?: number;
  maxDuration?: number;
  genres?: string[];
  maxWeight?: number;
};

export type Recommendation = Game & { reason: string };

type GamesResponse = { items: Game[]; total: number };
type RecommendationsResponse = { preferences: Preferences; items: Recommendation[] };
type ApiErrorResponse = { error?: { message?: string } };

const apiBase = import.meta.env.VITE_API_BASE_URL ?? '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new Error('Cannot reach the server. Check that the API is running and try again.');
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const body = await response.json() as ApiErrorResponse;
      message = body.error?.message ?? message;
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export function getGames(filters: Preferences = {}): Promise<GamesResponse> {
  const query = new URLSearchParams();
  if (filters.players !== undefined) query.set('players', String(filters.players));
  if (filters.maxDuration !== undefined) query.set('maxDuration', String(filters.maxDuration));
  if (filters.genres?.[0]) query.set('genre', filters.genres[0]);
  if (filters.maxWeight !== undefined) query.set('maxWeight', String(filters.maxWeight));
  const suffix = query.size > 0 ? `?${query.toString()}` : '';
  return request(`/games${suffix}`);
}

export function recommend(prompt: string): Promise<RecommendationsResponse> {
  return request('/recommend', {
    method: 'POST',
    body: JSON.stringify({ prompt, privacyConsent: true, limit: 5 }),
  });
}
