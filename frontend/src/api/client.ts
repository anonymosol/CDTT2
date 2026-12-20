import createClient from 'openapi-fetch';
import { z } from 'zod';
import type { paths } from './schema';
import type { paths as LivePaths } from './schema.live';
import { liveCatalogSchema } from './catalog';
import {
  gameSchema,
  isDemo,
  recommendationSchema,
  userGameSchema,
  userSchema,
  type UserGame,
} from './models';
import type {
  AskPayload,
  FeedbackItem,
  FeedbackPayload,
  FeedbackStatus,
  Game as RulesGame,
  LearnPack,
  QuestionStat,
  RulesAnswer,
  TeachPack,
} from './types';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.MODE === 'test' ? window.location.origin : '');

function fetchWithTimeout(request: Request) {
  const signal = timeoutSignal(request.signal);
  return fetch(request, signal ? { signal } : {});
}

const client = createClient<paths>({
  baseUrl: API_BASE_URL,
  credentials: 'include',
  fetch: fetchWithTimeout,
});
const publicClient = createClient<LivePaths>({
  baseUrl: API_BASE_URL,
  credentials: 'omit',
  fetch: fetchWithTimeout,
});

function timeoutSignal(signal?: AbortSignal | null): AbortSignal | undefined {
  // Vitest uses Node fetch with jsdom signals, which are from different realms.
  if (import.meta.env.MODE === 'test') return undefined;
  const timeout = AbortSignal.timeout(20000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export class ApiError extends Error {
  status: number;
  retryAfter?: number;
  constructor(message: string, status = 0, retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

type Result = { data?: unknown; error?: unknown; response: Response };

function retryAfterSeconds(response: Response): number | undefined {
  const header = response.headers.get('Retry-After');
  return header && /^\d+$/.test(header) ? Number(header) : undefined;
}

function check<T>(result: Result, schema: z.ZodType<T>): T {
  if (!result.response.ok) {
    const flat = z
      .object({ message: z.string(), retryAfter: z.number().optional() })
      .safeParse(result.error);
    const nested = z.object({ error: z.object({ message: z.string() }) }).safeParse(result.error);
    const status = result.response.status;
    const message = nested.success
      ? nested.data.error.message
      : 'Yêu cầu chưa thực hiện được. Vui lòng thử lại.';
    throw new ApiError(
      flat.success ? flat.data.message : status === 429 ? 'Đã đạt giới hạn yêu cầu.' : message,
      status,
      (flat.success ? flat.data.retryAfter : undefined) ?? retryAfterSeconds(result.response),
    );
  }
  const parsed = schema.safeParse(result.data);
  if (!parsed.success)
    throw new ApiError('Dữ liệu trả về chưa đúng định dạng. Vui lòng thử lại sau.', 502);
  return parsed.data;
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiError
    ? `${error.message}${error.retryAfter ? ` Thử lại sau ${error.retryAfter} giây.` : ''}`
    : 'Không kết nối được dịch vụ. Kiểm tra mạng rồi thử lại nhé.';

export type Filters = {
  q?: string;
  players?: number;
  time?: number;
  weight?: number;
  genre?: string;
  page?: number;
  pageSize?: number;
};

const PAGE_SIZE = 6;
const catalogResponseSchema = z.object({
  items: z.array(gameSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

const rulesGameOptionsSchema = z.array(z.object({
  id: z.string(),
  name: z.string(),
  hasRules: z.boolean(),
}));
const rulesCatalogResponseSchema = z.union([
  rulesGameOptionsSchema,
  catalogResponseSchema.extend({ items: rulesGameOptionsSchema }),
]);

async function liveCatalog(filters: Filters, signal?: AbortSignal) {
  const result = await publicClient.GET('/api/games', {
    params: { query: gameQuery(filters) },
    signal,
  });
  return check(result, liveCatalogSchema);
}

function gameQuery(filters: Filters) {
  return {
    q: filters.q?.trim() || undefined,
    players: filters.players,
    maxDuration: filters.time,
    genre: filters.genre,
    maxWeight: filters.weight,
    page: filters.page ?? 1,
    pageSize: filters.pageSize ?? PAGE_SIZE,
  };
}

const BASE = `${API_BASE_URL.replace(/\/$/, '')}/api`;
const rulesAnswerSchema = z.object({
  found: z.boolean(),
  answer: z.string().max(2000),
  citations: z.array(z.object({
    chunkId: z.uuid(),
    gameId: z.string(),
    source: z.string(),
    sourceUrl: z.url().refine((value) => /^https?:\/\//i.test(value)),
    section: z.string(),
    sectionTitle: z.string(),
    page: z.number().int().positive().nullable(),
    snippet: z.string().max(320),
    documentVersion: z.number().int().positive(),
  }).strict()),
  reasonCode: z.enum(['no_active_rules', 'evidence_insufficient']).nullable(),
}).strict();
const backendRecommendationSchema = z.object({
  preferences: z.object({
    players: z.number().int().min(1).max(20).optional(),
    maxDuration: z.number().int().min(1).max(1440).optional(),
    genres: z.array(z.string()).max(8).optional(),
    maxWeight: z.number().min(1).max(5).optional(),
  }).strict(),
  items: z.array(z.object({
    ...gameSchema.shape,
    reason: z.string(),
  }).strict()).max(5),
}).strict();

function isLiveApi(): boolean {
  return import.meta.env.VITE_API_MODE === 'live' || !isDemo;
}

function formatRecommendationInterpretation(
  preferences: z.infer<typeof backendRecommendationSchema>['preferences'],
  hiddenGameCount: number,
): string {
  const details: string[] = [];
  if (preferences.players !== undefined) details.push(`${preferences.players} người chơi`);
  if (preferences.maxDuration !== undefined) details.push(`tối đa ${preferences.maxDuration} phút`);
  if (preferences.genres?.length) details.push(`thể loại ${preferences.genres.join(', ')}`);
  if (preferences.maxWeight !== undefined) details.push(`độ khó tối đa ${preferences.maxWeight}/5`);
  const summary = details.length
    ? `Bộ lọc nhận diện: ${details.join(', ')}.`
    : 'AI chưa nhận diện bộ lọc cụ thể; kết quả dựa trên danh mục game.';
  const source = 'Game được truy vấn từ danh mục PostgreSQL.';
  return hiddenGameCount > 0
    ? `${summary} Game đã chơi hoặc không thích được lọc trên thiết bị. ${source}`
    : `${summary} ${source}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const signal = timeoutSignal(init?.signal);
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
    credentials: 'include',
    signal,
  });
  if (!res.ok) {
    const detail = await res.text();
    let message = `API ${res.status}: ${detail}`;
    try {
      const errorSchema = z.union([
        z.object({ error: z.object({ message: z.string() }) }),
        z.object({ message: z.string() }),
      ]);
      const parsed = errorSchema.safeParse(JSON.parse(detail));
      if (parsed.success) {
        message = 'error' in parsed.data ? parsed.data.error.message : parsed.data.message;
      }
    } catch {
      // Keep the response body in the error when the server does not return JSON.
    }
    throw new ApiError(message, res.status, retryAfterSeconds(res));
  }
  return (await res.json()) as T;
}

export const api = {
  async games(filters: Filters = {}, signal?: AbortSignal) {
    if (!isDemo) {
      return liveCatalog(filters, signal);
    }
    const result = await client.GET('/api/games', {
      params: { query: gameQuery(filters) },
      signal,
    });
    return check(result, catalogResponseSchema);
  },
  async game(id: string, signal?: AbortSignal) {
    const result = await client.GET('/api/games/{id}', {
      params: { path: { id } },
      credentials: isDemo ? 'include' : 'omit',
      signal,
    });
    if (!isDemo && result.response.status === 404) {
      const catalog = await liveCatalog({ page: 1, pageSize: 100 }, signal);
      const game = catalog.items.find((item) => item.id === id);
      if (game) return game;
      throw new ApiError('Không tìm thấy boardgame này.', 404);
    }
    return check(result, gameSchema);
  },
  async recommend(
    query: string,
    excludedIds: string[],
    signal?: AbortSignal,
    privacyConsent = false,
  ) {
    if (!isLiveApi()) {
      return check(
        await client.POST('/api/recommend', { body: { query, excludedIds }, signal }),
        recommendationSchema,
      );
    }
    if (!privacyConsent) {
      throw new ApiError('Đồng ý gửi mô tả buổi chơi đến nhà cung cấp AI trước khi tiếp tục.', 400);
    }

    const result = await request<unknown>('/recommend', {
      method: 'POST',
      body: JSON.stringify({ prompt: query, privacyConsent: true }),
      signal,
    });
    const parsed = backendRecommendationSchema.safeParse(result);
    if (!parsed.success) {
      throw new ApiError('Kết quả gợi ý chưa đúng định dạng từ backend.', 502);
    }

    const excluded = new Set(excludedIds);
    const items = parsed.data.items
      .filter((game) => !excluded.has(game.id))
      .map(({ reason, ...game }) => ({ game, reason }));
    return {
      items,
      mode: 'live' as const,
      interpretation: formatRecommendationInterpretation(
        parsed.data.preferences,
        parsed.data.items.length - items.length,
      ),
    };
  },
  async me() {
    const result = await client.GET('/api/me');
    if (result.response.status === 401) return null;
    return check(result, userSchema);
  },
  async authenticate(
    mode: 'login' | 'register',
    body: { name?: string; email: string; password: string },
  ) {
    return check(
      mode === 'login'
        ? await client.POST('/api/auth/login', { body })
        : await client.POST('/api/auth/register', { body }),
      userSchema,
    );
  },
  async logout() {
    const result = await client.POST('/api/auth/logout');
    if (!result.response.ok && result.response.status !== 401) check(result, z.unknown());
  },
  async shelf() {
    return check(await client.GET('/api/me/games'), z.array(userGameSchema));
  },
  async save(record: UserGame) {
    return check(
      await client.PUT('/api/me/games/{gameId}', {
        params: { path: { gameId: record.gameId } },
        body: record,
      }),
      userGameSchema,
    );
  },
  async removeFromShelf(gameId: string) {
    const result = await client.DELETE('/api/me/games/{gameId}', {
      params: { path: { gameId } },
    });
    if (!result.response.ok) check(result, z.unknown());
  },
  async merge(games: UserGame[]) {
    return check(
      await client.POST('/api/me/merge-guest', { body: { games } }),
      z.array(userGameSchema),
    );
  },
  async listGames() {
    const games: z.infer<typeof rulesGameOptionsSchema> = [];
    for (let page = 1; ; page += 1) {
      const result = await request<unknown>(`/games?source=rules&page=${page}`);
      const parsed = rulesCatalogResponseSchema.safeParse(result);
      if (!parsed.success) {
        throw new ApiError('Danh sách game trả về chưa đúng định dạng.', 502);
      }
      const catalog = parsed.data;
      if (Array.isArray(catalog)) return catalog;
      if (catalog.page !== page) {
        throw new ApiError('Danh sách game trả về sai trang.', 502);
      }

      games.push(...catalog.items);
      if (catalog.items.length === 0 || page * catalog.pageSize >= catalog.total) return games;
    }
  },
  async rulesGameName(gameId: string): Promise<string | undefined> {
    const result = await request<unknown>('/games?source=rules');
    const parsed = z.union([
      z.array(z.object({ id: z.string(), name: z.string() })),
      z.object({
        items: z.array(z.object({ id: z.string(), name: z.string() })),
        total: z.number().int().nonnegative(),
      }),
    ]).safeParse(result);
    if (!parsed.success) {
      throw new ApiError('Danh sách game trả về chưa đúng định dạng.', 502);
    }
    const games = Array.isArray(parsed.data) ? parsed.data : parsed.data.items;
    return games.find((game) => game.id === gameId)?.name;
  },
  getLearn: (gameId: string) => request<LearnPack>(`/games/${encodeURIComponent(gameId)}/learn`),
  getTeach: (gameId: string) => request<TeachPack>(`/games/${encodeURIComponent(gameId)}/teach`),
  async askRules(payload: AskPayload): Promise<RulesAnswer> {
    const result = await request<unknown>('/rules/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const parsed = rulesAnswerSchema.safeParse(result);
    if (!parsed.success) {
      throw new ApiError('Câu trả lời luật trả về chưa đúng định dạng.', 502);
    }
    return parsed.data;
  },
  sendFeedback: (payload: FeedbackPayload) =>
    request<{ ok: true }>('/feedback', { method: 'POST', body: JSON.stringify(payload) }),
  getFeedbackQueue: () => request<FeedbackItem[]>('/admin/feedback'),
  patchFeedback: (id: string, status: FeedbackStatus) =>
    request<FeedbackItem>('/admin/feedback', {
      method: 'PATCH',
      body: JSON.stringify({ id, status }),
    }),
  addGame: (game: Omit<RulesGame, 'id' | 'hasRules'> & { id?: string }) =>
    request<RulesGame>('/admin/games', { method: 'POST', body: JSON.stringify(game) }),
  uploadRules: (gameId: string, payload: { content: string; sourceUrl?: string }) =>
    request<{ ok: true; sections: number }>(`/admin/games/${encodeURIComponent(gameId)}/rules`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getQuestionStats: () => request<QuestionStat[]>('/admin/questions/stats'),
};
