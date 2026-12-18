import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  gameCatalogRepository,
  type GameCatalogRepository,
} from '../db/gameCatalogRepository';
import { ApiError } from '../errors';
import {
  explainMatch,
  parseNaturalLanguage,
  type Preferences,
  preferencesSchema,
} from '../services/recommendation';

export type RecommendationParser = (
  prompt: string,
  availableGenres: string[],
) => Promise<Preferences>;

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(1000).optional(),
  privacyConsent: z.literal(true).optional(),
  preferences: preferencesSchema.optional(),
  limit: z.number().int().min(1).max(5).default(5),
}).refine((request) =>
  request.preferences !== undefined ||
  request.prompt !== undefined && request.privacyConsent === true,
{
  message: 'Provide structured preferences or consent to send a prompt for processing.',
});

export function createRecommendationRouter(
  catalog: GameCatalogRepository = gameCatalogRepository,
  parsePrompt: RecommendationParser = parseNaturalLanguage,
) {
  const router = Router();
  const requestLimit = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many recommendation requests. Try again shortly.',
      },
    },
  });

  router.post('/', requestLimit, async (req, res, next) => {
    const request = requestSchema.safeParse(req.body);
    if (!request.success) {
      next(new ApiError(
        400,
        'INVALID_REQUEST',
        'Provide valid structured preferences or consent to send a prompt for processing.',
      ));
      return;
    }

    try {
      let preferences: Preferences;
      if (request.data.preferences) {
        preferences = request.data.preferences;
      } else if (request.data.prompt) {
        const availableGenres = await catalog.listGenres();
        preferences = await parsePrompt(request.data.prompt, availableGenres);
      } else {
        throw new ApiError(400, 'INVALID_REQUEST', 'Provide a prompt or valid structured preferences.');
      }

      const { items } = await catalog.list({
        players: preferences.players,
        maxDuration: preferences.maxDuration,
        genre: preferences.genres,
        maxWeight: preferences.maxWeight,
        page: 1,
        pageSize: 100,
      });
      const results = items.slice(0, request.data.limit).map((game) => ({
        ...game,
        reason: explainMatch(game, preferences),
      }));

      res.json({ preferences, items: results });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
