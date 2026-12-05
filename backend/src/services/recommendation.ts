import { z } from 'zod';
import { env } from '../config/env';
import { ApiError } from '../errors';
import type { Game } from './gameCatalog';

export const preferencesSchema = z.object({
  players: z.number().int().min(1).max(20).optional(),
  maxDuration: z.number().int().min(1).max(1440).optional(),
  genres: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
  maxWeight: z.number().min(1).max(5).optional(),
});

export type Preferences = z.infer<typeof preferencesSchema>;

export function filterGames(games: Game[], preferences: Preferences, limit = 5): Game[] {
  const requestedGenres = new Set((preferences.genres ?? []).map((genre) => genre.toLowerCase()));

  return games
    .filter((game) => {
      if (preferences.players !== undefined &&
        (preferences.players < game.minPlayers || preferences.players > game.maxPlayers)) {
        return false;
      }
      if (preferences.maxDuration !== undefined && game.maxPlayTime > preferences.maxDuration) {
        return false;
      }
      if (preferences.maxWeight !== undefined && game.weight > preferences.maxWeight) {
        return false;
      }
      if (requestedGenres.size > 0 &&
        !game.genres.some((genre) => requestedGenres.has(genre.toLowerCase()))) {
        return false;
      }
      return true;
    })
    .sort((left, right) =>
      left.maxPlayTime - right.maxPlayTime ||
      left.weight - right.weight ||
      left.name.localeCompare(right.name),
    )
    .slice(0, limit);
}

export async function parseNaturalLanguage(prompt: string): Promise<Preferences> {
  if (!env.OPENAI_API_KEY) {
    throw new ApiError(
      503,
      'AI_NOT_CONFIGURED',
      'Natural-language recommendations require OPENAI_API_KEY. Structured filters remain available.',
    );
  }

  let response: Response;
  try {
    response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'Convert a boardgame request into JSON filters only. Use optional keys players (integer), maxDuration (minutes), genres (array of short strings), maxWeight (1.0 to 5.0). Do not guess missing preferences. Return {} when no filters can be inferred.',
          },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    console.error('OpenAI recommendation request failed', error);
    throw new ApiError(502, 'AI_PROVIDER_UNAVAILABLE', 'The recommendation provider is unavailable.');
  }

  if (!response.ok) {
    console.error(`OpenAI recommendation request returned HTTP ${response.status}`);
    throw new ApiError(502, 'AI_PROVIDER_ERROR', 'The recommendation provider could not process the request.');
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The recommendation provider returned invalid data.');
  }
  const responseSchema = z.object({
    choices: z.array(z.object({
      message: z.object({ content: z.string().nullable() }),
    })).min(1),
  });
  const responseData = responseSchema.safeParse(payload);
  if (!responseData.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The recommendation provider returned invalid data.');
  }
  const content = responseData.data.choices[0].message.content;

  if (!content) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The recommendation provider returned no preferences.');
  }

  let candidate: unknown;
  try {
    candidate = JSON.parse(content);
  } catch {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The recommendation provider returned invalid preferences.');
  }

  const parsed = preferencesSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The recommendation provider returned invalid preferences.');
  }
  return parsed.data;
}

export function explainMatch(game: Game, preferences: Preferences): string {
  const details: string[] = [];
  if (preferences.players !== undefined) details.push(`supports ${preferences.players} players`);
  if (preferences.maxDuration !== undefined) details.push(`plays in about ${game.maxPlayTime} minutes or less`);
  if (preferences.genres?.length) details.push(`matches ${game.genres.join(', ')}`);
  if (preferences.maxWeight !== undefined) details.push(`has a complexity rating of ${game.weight}/5`);
  return details.length > 0 ? `Recommended because it ${details.join(' and ')}.` : 'Matches the available game catalog.';
}
