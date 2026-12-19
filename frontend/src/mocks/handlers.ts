import { http, HttpResponse, delay } from 'msw';
import { z } from 'zod';
import {
  credentialsSchema,
  recommendationRequestSchema,
  userGameSchema,
  userSchema,
  type User,
  type UserGame,
} from '../api/models';
import type {
  AskPayload,
  FeedbackItem,
  FeedbackPayload,
  FeedbackStatus,
  Game as RulesGame,
  QuestionStat,
} from '../api/types';
import { games as discoveryGames, filterGames, mergeRecords, sampleRecommendations } from './catalog';
import type { RuleDoc } from './search';
import { answerFromIndex, buildSearchIndex } from './search';
import mockData from './data.json';

const studyGames = structuredClone(mockData.games) as RulesGame[];
const rules = structuredClone(mockData.rules) as Record<string, RuleDoc>;
const learnPacks = structuredClone(mockData.learn) as Record<string, unknown>;
const teachPacks = structuredClone(mockData.teach) as Record<string, unknown>;
const seedQuestions = mockData.seedQuestions as {
  id: string;
  game: string;
  type: string;
  question: string;
  answer?: string;
  anchor?: string;
}[];

let index = buildSearchIndex(rules);
const feedback: FeedbackItem[] = [];
const askedLog: { gameId: string; question: string; at: string }[] = [];

export function resetMocksState() {
  feedback.length = 0;
  askedLog.length = 0;
}

function uid(): string {
  return `fb-${Math.random().toString(36).slice(2, 10)}`;
}

function findGame(gameId: string): RulesGame | undefined {
  return studyGames.find((game) => game.id === gameId);
}

const error = (message: string, status = 400) => HttpResponse.json({ message }, { status });
const badRequest = (message: string) => HttpResponse.json({ error: message }, { status: 400 });
const read = (key: string): unknown => {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};
const currentUser = (): User | null => {
  const result = userSchema.safeParse(read('bga-demo-user'));
  return result.success ? result.data : null;
};
const shelfKey = (user: User) => `bga-demo-shelf:${user.id}`;
const shelf = (user: User): UserGame[] => {
  const result = z.array(userGameSchema).safeParse(read(shelfKey(user)));
  return result.success ? result.data : [];
};
const saveShelf = (user: User, records: UserGame[]) =>
  sessionStorage.setItem(shelfKey(user), JSON.stringify(records));

async function fault() {
  const scenario = sessionStorage.getItem('bga-demo-scenario');
  await delay(scenario === 'slow' ? 2200 : 180);
  if (scenario === 'error') return error('Không thể kết nối lúc này. Bạn thử lại nhé.', 503);
  if (scenario === 'rate-limit')
    return HttpResponse.json(
      { message: 'Đã đạt giới hạn yêu cầu. Vui lòng thử lại sau.', retryAfter: 10 },
      { status: 429, headers: { 'Retry-After': '10' } },
    );
}

function combinedGames() {
  return [
    ...discoveryGames,
    ...studyGames.map((game) => ({ ...game, duration: game.durationMax })),
  ];
}

export const handlers = [
  http.get('*/api/games', async ({ request }) => {
    const failed = await fault();
    if (failed) return failed;
    const params = new URL(request.url).searchParams;
    for (const key of ['players', 'maxDuration', 'maxWeight', 'page', 'pageSize']) {
      const value = params.get(key);
      const number = Number(value);
      if (value && (
        !Number.isFinite(number) ||
        number <= 0 ||
        (key !== 'maxWeight' && !Number.isInteger(number)) ||
        (key === 'page' && number > 1_000_000) ||
        (key === 'pageSize' && number > 100)
      ))
        return error('Bộ lọc không hợp lệ.');
    }
    const rulesOnly = params.get('source') === 'rules';
    const all = sessionStorage.getItem('bga-demo-scenario') === 'empty'
      ? []
      : rulesOnly
        ? studyGames
        : filterGames(combinedGames(), params);
    const page = Math.max(1, Math.floor(Number(params.get('page') || 1)));
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(params.get('pageSize') || 6))));
    const items = all.slice((page - 1) * pageSize, page * pageSize);
    return HttpResponse.json({ items, total: all.length, page, pageSize }, {
      headers: { 'X-Total-Count': String(all.length), 'X-Page-Size': String(pageSize) },
    });
  }),
  http.get('*/api/games/:id', async ({ params }) => {
    const failed = await fault();
    if (failed) return failed;
    const game = combinedGames().find((item) => item.id === params.id);
    return game ? HttpResponse.json(game) : error('Không tìm thấy boardgame này.', 404);
  }),
  http.post('*/api/recommend', async ({ request }) => {
    const failed = await fault();
    if (failed) return failed;
    const parsed = recommendationRequestSchema.safeParse(await request.json());
    return parsed.success
      ? HttpResponse.json(sampleRecommendations(parsed.data.query, parsed.data.excludedIds ?? []))
      : error('Hãy mô tả nhu cầu từ 3 đến 1.000 ký tự.');
  }),
  ...['login', 'register'].map((action) =>
    http.post(`*/api/auth/${action}`, async ({ request }) => {
      const failed = await fault();
      if (failed) return failed;
      const parsed = credentialsSchema.safeParse(await request.json());
      if (!parsed.success) return error('Kiểm tra email và mật khẩu (8–128 ký tự).');
      const email = parsed.data.email.toLowerCase();
      const user: User = {
        id: `demo-${email}`,
        name: parsed.data.name?.trim() || email.split('@')[0],
        email,
        role: 'user',
      };
      sessionStorage.setItem('bga-demo-user', JSON.stringify(user));
      return HttpResponse.json(user, { status: action === 'register' ? 201 : 200 });
    }),
  ),
  http.post('*/api/auth/logout', () => {
    sessionStorage.removeItem('bga-demo-user');
    return new HttpResponse(null, { status: 204 });
  }),
  http.get('*/api/me', () => {
    const user = currentUser();
    return user ? HttpResponse.json(user) : error('Bạn chưa đăng nhập.', 401);
  }),
  http.get('*/api/me/games', ({ request }) => {
    const user = currentUser();
    if (!user) return error('Phiên đăng nhập đã hết hạn.', 401);
    const flag = new URL(request.url).searchParams.get('status');
    return HttpResponse.json(
      shelf(user).filter((item) => !flag || item[flag as keyof UserGame] === true),
    );
  }),
  http.put('*/api/me/games/:gameId', async ({ request, params }) => {
    const failed = await fault();
    if (failed) return failed;
    const user = currentUser();
    if (!user) return error('Phiên đăng nhập đã hết hạn.', 401);
    const parsed = userGameSchema.safeParse(await request.json());
    if (
      !parsed.success ||
      parsed.data.gameId !== params.gameId ||
      !combinedGames().some((game) => game.id === params.gameId)
    )
      return error('Thông tin game không hợp lệ.');
    saveShelf(user, [...shelf(user).filter((item) => item.gameId !== params.gameId), parsed.data]);
    return HttpResponse.json(parsed.data);
  }),
  http.post('*/api/me/merge-guest', async ({ request }) => {
    const failed = await fault();
    if (failed) return failed;
    const user = currentUser();
    if (!user) return error('Phiên đăng nhập đã hết hạn.', 401);
    const parsed = z
      .object({ games: z.array(userGameSchema).max(200) })
      .safeParse(await request.json());
    if (
      !parsed.success ||
      parsed.data.games.some((record) => !combinedGames().some((game) => game.id === record.gameId))
    )
      return error('Dữ liệu khách không hợp lệ.');
    const merged = mergeRecords(shelf(user), parsed.data.games);
    saveShelf(user, merged);
    return HttpResponse.json(merged);
  }),
  http.get('/api/games/:gameId/learn', ({ params }) => {
    const gameId = String(params.gameId);
    const game = findGame(gameId);
    const pack = learnPacks[gameId];
    if (!game || !pack) {
      return HttpResponse.json({ error: 'Chưa có bộ luật cho game này' }, { status: 404 });
    }
    return HttpResponse.json({ ...pack, game });
  }),
  http.get('/api/games/:gameId/teach', ({ params }) => {
    const gameId = String(params.gameId);
    const game = findGame(gameId);
    const steps = teachPacks[gameId];
    if (!game || !steps) {
      return HttpResponse.json({ error: 'Chưa có bộ luật cho game này' }, { status: 404 });
    }
    const quiz = seedQuestions
      .filter((question) => question.game === gameId && question.type === 'factual' && question.answer)
      .map((question) => ({
        id: question.id,
        question: question.question,
        answer: question.answer ?? '',
        anchor: question.anchor ?? '',
      }));
    return HttpResponse.json({ game, steps, quiz });
  }),
  http.post('/api/rules/ask', async ({ request }) => {
    const body = (await request.json()) as Partial<AskPayload>;
    if (!body.gameId || !body.question?.trim()) return badRequest('Cần gameId và question');
    if (body.privacyConsent !== true) return badRequest('Cần đồng ý gửi câu hỏi đến dịch vụ AI');
    askedLog.push({
      gameId: body.gameId,
      question: body.question.trim(),
      at: new Date().toISOString(),
    });
    const result = answerFromIndex(index, body.gameId, body.question);
    return HttpResponse.json({
      found: result.found,
      answer: result.answer,
      reasonCode: result.found ? null : 'evidence_insufficient',
      citations: result.citations.map((citation) => ({
        chunkId: crypto.randomUUID(),
        gameId: citation.gameId,
        source: `${citation.gameId}.md`,
        sourceUrl: findGame(citation.gameId)?.sourceUrl ?? 'https://example.org/rules',
        section: citation.section,
        sectionTitle: `${citation.section} ${citation.title}`,
        page: null,
        snippet: citation.snippet,
        documentVersion: 1,
      })),
    });
  }),
  http.post('/api/feedback', async ({ request }) => {
    const body = (await request.json()) as Partial<FeedbackPayload>;
    if (body.kind !== 'correct' && body.kind !== 'wrong') {
      return badRequest('kind phải là correct hoặc wrong');
    }
    if (!body.gameId || !body.question?.trim()) return badRequest('Cần gameId và question');
    const item: FeedbackItem = {
      id: uid(),
      kind: body.kind,
      gameId: body.gameId,
      question: body.question.trim(),
      section: body.section,
      comment: body.comment,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    feedback.push(item);
    return HttpResponse.json({ ok: true as const });
  }),
  http.get('/api/admin/feedback', () => HttpResponse.json(feedback)),
  http.patch('/api/admin/feedback', async ({ request }) => {
    const body = (await request.json()) as { id?: string; status?: FeedbackStatus };
    const item = feedback.find((entry) => entry.id === body.id);
    if (!item) return HttpResponse.json({ error: 'Không tìm thấy phản hồi' }, { status: 404 });
    if (body.status !== 'open' && body.status !== 'resolved' && body.status !== 'rejected') {
      return badRequest('status không hợp lệ');
    }
    item.status = body.status;
    return HttpResponse.json(item);
  }),
  http.post('/api/admin/games', async ({ request }) => {
    const body = (await request.json()) as Partial<RulesGame>;
    if (!body.name?.trim()) return badRequest('Cần name');
    if (
      typeof body.minPlayers !== 'number' ||
      typeof body.maxPlayers !== 'number' ||
      body.minPlayers < 1 ||
      body.minPlayers > body.maxPlayers
    ) {
      return badRequest('Số người chơi không hợp lệ');
    }
    const slug =
      body.id?.trim() ||
      body.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    if (studyGames.some((game) => game.id === slug)) return badRequest(`id "${slug}" đã tồn tại`);
    const game: RulesGame = {
      id: slug,
      name: body.name.trim(),
      minPlayers: body.minPlayers,
      maxPlayers: body.maxPlayers,
      durationMin: body.durationMin ?? 20,
      durationMax: body.durationMax ?? 60,
      weight: body.weight ?? 2,
      genres: body.genres ?? ['family'],
      description: body.description ?? '',
      sourceUrl: body.sourceUrl ?? '',
      hasRules: false,
    };
    studyGames.push(game);
    return HttpResponse.json(game, { status: 201 });
  }),
  http.post('/api/admin/games/:gameId/rules', async ({ params, request }) => {
    const gameId = String(params.gameId);
    if (!findGame(gameId)) {
      return HttpResponse.json({ error: 'Game không tồn tại' }, { status: 404 });
    }
    const body = (await request.json()) as { content?: string; sourceUrl?: string };
    const content = body.content?.trim();
    if (!content) return badRequest('Cần content');
    const chunks = content.split(/^## /m).filter((chunk) => chunk.trim());
    const sections = chunks.map((chunk, i) => {
      const [first, ...rest] = chunk.split('\n');
      const match = /^(\d+)\.\s*(.+)/.exec(first.trim());
      return {
        num: match ? match[1] : String(i + 1),
        title: match ? match[2].trim() : first.trim(),
        body: rest,
        subs: [],
      };
    });
    rules[gameId] = { title: findGame(gameId)!.name, sections };
    index = buildSearchIndex(rules);
    const game = findGame(gameId)!;
    game.hasRules = true;
    return HttpResponse.json({ ok: true as const, sections: sections.length });
  }),
  http.get('/api/admin/questions/stats', () => {
    const stats: QuestionStat[] = studyGames.map((game) => {
      const asked = askedLog.filter((entry) => entry.gameId === game.id);
      const counts = new Map<string, number>();
      for (const entry of asked)
        counts.set(entry.question, (counts.get(entry.question) ?? 0) + 1);
      const topQuestions = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([question, count]) => ({ question, count }));
      return {
        gameId: game.id,
        gameName: game.name,
        seedCount: seedQuestions.filter((question) => question.game === game.id).length,
        askedCount: asked.length,
        topQuestions,
      };
    });
    return HttpResponse.json(stats);
  }),
];
