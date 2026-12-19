import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../errors';
import type { GameCatalogRepository } from '../db/gameCatalogRepository';

const querySchema = z.object({
  q: z.string().trim().max(100).optional(),
  players: z.coerce.number().int().min(1).max(20).optional(),
  maxDuration: z.coerce.number().int().min(1).max(1440).optional(),
  genre: z.string().trim().min(1).max(40).optional(),
  maxWeight: z.coerce.number().min(1).max(5).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(6),
});

export function createGamesRouter(catalog: GameCatalogRepository) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    const query = querySchema.safeParse(req.query);
    if (!query.success) {
      next(new ApiError(400, 'INVALID_QUERY', 'One or more game filters are invalid.'));
      return;
    }

    try {
      const result = await catalog.list(query.data);
      res.setHeader('X-Total-Count', String(result.total));
      res.setHeader('X-Page-Size', String(result.pageSize));
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const game = await catalog.findById(req.params.id);
      if (!game) {
        next(new ApiError(404, 'NOT_FOUND', 'Không tìm thấy boardgame này.'));
        return;
      }
      res.json(game);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
