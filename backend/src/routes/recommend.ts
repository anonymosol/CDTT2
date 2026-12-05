import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ApiError } from '../errors';
import type { Game } from '../services/gameCatalog';
import {
  explainMatch,
  filterGames,
  parseNaturalLanguage,
  type Preferences,
  preferencesSchema,
} from '../services/recommendation';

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

export function createRecommendationRouter(games: Game[]) {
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
        preferences = await parseNaturalLanguage(request.data.prompt);
      } else {
        throw new ApiError(400, 'INVALID_REQUEST', 'Provide a prompt or valid structured preferences.');
      }

      const results = filterGames(games, preferences, request.data.limit).map((game) => ({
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
