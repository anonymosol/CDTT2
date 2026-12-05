import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../errors';
import type { Game } from '../services/gameCatalog';
import { filterGames, preferencesSchema } from '../services/recommendation';

const querySchema = z.object({
  players: z.coerce.number().int().min(1).max(20).optional(),
  maxDuration: z.coerce.number().int().min(1).max(1440).optional(),
  genre: z.string().trim().min(1).max(40).optional(),
  maxWeight: z.coerce.number().min(1).max(5).optional(),
});

export function createGamesRouter(games: Game[]) {
  const router = Router();

  router.get('/', (req, res, next) => {
    const query = querySchema.safeParse(req.query);
    if (!query.success) {
      next(new ApiError(400, 'INVALID_QUERY', 'One or more game filters are invalid.'));
      return;
    }

    const filters = preferencesSchema.parse({
      players: query.data.players,
      maxDuration: query.data.maxDuration,
      genres: query.data.genre ? [query.data.genre] : undefined,
      maxWeight: query.data.maxWeight,
    });
    const gamesFound = filterGames(games, filters, 100);
    res.json({ items: gamesFound, total: gamesFound.length });
  });

  return router;
}
