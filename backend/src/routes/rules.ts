import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../errors';

export const rulesRouter = Router();

rulesRouter.post('/ask', (req, res, next) => {
  const request = z.object({
    gameId: z.string().min(1).max(100),
    question: z.string().trim().min(1).max(1000),
  }).safeParse(req.body);

  if (!request.success) {
    next(new ApiError(400, 'INVALID_REQUEST', 'A game ID and question are required.'));
    return;
  }

  res.json({
    found: false,
    answer: 'No licensed rules documents are available in this installation, so I cannot answer reliably.',
    citations: [],
  });
});
