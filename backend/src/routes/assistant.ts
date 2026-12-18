import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ApiError } from '../errors';
import { answerDatabaseQuestion, type DatabaseAssistantAnswerer } from '../services/databaseAssistant';

const requestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  privacyConsent: z.literal(true),
}).strict();

export function createAssistantRouter(
  answerer: DatabaseAssistantAnswerer = answerDatabaseQuestion,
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
        message: 'Too many assistant queries. Try again shortly.',
      },
    },
  });

  router.post('/query', requestLimit, async (req, res, next) => {
    const request = requestSchema.safeParse(req.body);
    if (!request.success) {
      next(new ApiError(
        400,
        'INVALID_REQUEST',
        'Provide a question and explicit privacy consent.',
      ));
      return;
    }

    try {
      res.json(await answerer(request.data.question));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
