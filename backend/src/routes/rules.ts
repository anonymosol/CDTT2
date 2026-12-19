import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ApiError } from '../errors';
import { answerRules, type RulesAnswerer } from '../services/rules';

const requestSchema = z.object({
  gameId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  question: z.string().trim().min(1).max(1000),
  privacyConsent: z.literal(true),
}).strict();

export function createRulesRouter(answerer: RulesAnswerer = answerRules) {
  const router = Router();
  const requestLimit = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many rules questions. Try again shortly.',
      },
    },
  });

  router.post('/ask', requestLimit, async (req, res, next) => {
    const request = requestSchema.safeParse(req.body);
    if (!request.success) {
      next(new ApiError(
        400,
        'INVALID_REQUEST',
        'Provide a valid game ID, question and explicit privacy consent.',
      ));
      return;
    }

    try {
      res.json(await answerer({
        gameId: request.data.gameId,
        question: request.data.question,
      }));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
