import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import {
  accountRepository,
  type AccountRepository,
  type ShelfRecord,
} from '../db/accountRepository';
import { ApiError } from '../errors';
import {
  clearSessionCookie,
  createRequireSession,
  currentUser,
  issueSessionCookie,
  requireAdmin,
  requireTrustedOrigin,
  requestSessionToken,
  toPublicUser,
} from '../middleware/authentication';
import {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../services/authentication';

const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const registerSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  email: emailSchema,
  password: z.string().min(8).max(128),
}).strict();
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
}).strict();
const userGameSchema = z.object({
  gameId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  played: z.boolean(),
  owned: z.boolean(),
  wishlist: z.boolean(),
  disliked: z.boolean(),
  rating: z.number().int().min(1).max(5).nullable(),
  notes: z.string().max(1000),
}).strict();
const mergeSchema = z.object({
  games: z.array(userGameSchema).max(200),
}).strict();
const gameStatusSchema = z.enum(['played', 'owned', 'wishlist', 'disliked']);

const authenticationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_request, response) => {
    response.status(429).json({
      error: {
        code: 'AUTH_RATE_LIMITED',
        message: 'Thử lại sau ít phút.',
      },
    });
  },
});

function invalidRequest(): ApiError {
  return new ApiError(400, 'INVALID_REQUEST', 'Thông tin đăng nhập hoặc dữ liệu gửi lên không hợp lệ.');
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505';
}

function asShelfRecord(value: z.infer<typeof userGameSchema>): ShelfRecord {
  return value;
}

export function createAccountRouter(
  repository: AccountRepository = accountRepository,
) {
  const router = Router();

  router.post('/auth/register', requireTrustedOrigin, authenticationLimiter, async (request, response) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) throw invalidRequest();

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + sessionLifetimeMs);
    let user;
    try {
      user = await repository.createUserWithSession({
        name: parsed.data.name ?? parsed.data.email.split('@')[0],
        email: parsed.data.email,
        passwordHash: await hashPassword(parsed.data.password),
        tokenHash: hashSessionToken(token),
        expiresAt,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, 'EMAIL_ALREADY_REGISTERED', 'Email này đã được đăng ký.');
      }
      throw error;
    }

    issueSessionCookie(response, token, expiresAt);
    response.status(201).json(toPublicUser(user));
  });

  router.post('/auth/login', requireTrustedOrigin, authenticationLimiter, async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) throw invalidRequest();

    const user = await repository.findUserByEmail(parsed.data.email);
    const validPassword = await verifyPassword(parsed.data.password, user?.passwordHash ?? null);
    if (!user || !validPassword) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + sessionLifetimeMs);
    await repository.updateLastLogin(user.id);
    await repository.createSession(user.id, hashSessionToken(token), expiresAt);
    issueSessionCookie(response, token, expiresAt);
    response.json(toPublicUser(user));
  });

  router.post('/auth/logout', requireTrustedOrigin, async (request, response) => {
    const token = requestSessionToken(request);
    if (token) await repository.deleteSession(hashSessionToken(token));
    clearSessionCookie(response);
    response.status(204).end();
  });

  const requireSession = createRequireSession(repository);
  router.use('/me', requireTrustedOrigin, requireSession);

  router.get('/me', (request, response) => {
    response.json(currentUser(request));
  });

  router.get('/me/games', async (request, response) => {
    const parsedStatus = gameStatusSchema.optional().safeParse(request.query.status);
    if (!parsedStatus.success) throw invalidRequest();
    const user = currentUser(request);
    response.json(await repository.listGames(user.id, parsedStatus.data));
  });

  router.put('/me/games/:gameId', async (request, response) => {
    const gameId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).safeParse(request.params.gameId);
    const record = userGameSchema.safeParse(request.body);
    if (!gameId.success || !record.success || record.data.gameId !== gameId.data) {
      throw invalidRequest();
    }

    const saved = await repository.saveGame(currentUser(request).id, asShelfRecord(record.data));
    if (!saved) throw new ApiError(404, 'GAME_NOT_FOUND', 'Không tìm thấy game đã phát hành.');
    response.json(saved);
  });

  router.delete('/me/games/:gameId', async (request, response) => {
    const gameId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).safeParse(request.params.gameId);
    if (!gameId.success) throw invalidRequest();

    await repository.deleteGame(currentUser(request).id, gameId.data);
    response.status(204).end();
  });

  router.post('/me/merge-guest', async (request, response) => {
    const parsed = mergeSchema.safeParse(request.body);
    if (!parsed.success) throw invalidRequest();
    const user = currentUser(request);
    response.json(await repository.mergeGames(user.id, parsed.data.games.map(asShelfRecord)));
  });

  router.use('/admin', requireTrustedOrigin, requireSession, requireAdmin);
  router.get('/admin/access', (request, response) => {
    response.json({
      user: currentUser(request),
      permissions: ['manage_catalog', 'manage_rules', 'review_feedback', 'view_stats'],
    });
  });

  return router;
}
