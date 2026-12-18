import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { llmClient } from '../ai/llm/client';
import { env } from '../config/env';
import { ApiError } from '../errors';
import type { Game } from './gameCatalog';

const recommendationPrompt = readFile(
  resolve(__dirname, '..', 'ai', 'prompts', 'recommendation.v1.md'),
  'utf8',
);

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

export async function parseNaturalLanguage(
  prompt: string,
  availableGenres: string[] = [],
): Promise<Preferences> {
  if (!env.LLM_API_KEY) {
    throw new ApiError(
      503,
      'AI_NOT_CONFIGURED',
      'The configured AI provider is not ready. Structured filters remain available.',
    );
  }

  let content: string;
  try {
    content = await llmClient.generateJson(
      await recommendationPrompt,
      JSON.stringify({ request: prompt, availableGenres }),
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'AI_PROVIDER_UNAVAILABLE', 'The recommendation provider is unavailable.');
  }

  let candidate: unknown;
  try {
    candidate = JSON.parse(content);
  } catch {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned invalid preferences.');
  }

  const parsed = preferencesSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned invalid preferences.');
  }

  const genreLookup = new Map(availableGenres.map((genre) => [genre.toLowerCase(), genre]));
  const genres = parsed.data.genres?.map((genre) => {
    const canonicalGenre = genreLookup.get(genre.toLowerCase());
    if (!canonicalGenre) {
      throw new ApiError(
        502,
        'AI_INVALID_RESPONSE',
        'The recommendation provider returned a genre outside the published catalog.',
      );
    }
    return canonicalGenre;
  });
  return {
    ...parsed.data,
    ...(genres ? { genres: [...new Set(genres)] } : {}),
  };
}

export function explainMatch(
  game: { genres: string[]; weight: number; maxPlayTime: number | null },
  preferences: Preferences,
): string {
  const details: string[] = [];
  if (preferences.players !== undefined) details.push(`supports ${preferences.players} players`);
  if (preferences.maxDuration !== undefined && game.maxPlayTime !== null) {
    details.push(`plays in about ${game.maxPlayTime} minutes or less`);
  }
  const requestedGenres = new Set((preferences.genres ?? []).map((genre) => genre.toLowerCase()));
  const matchedGenres = game.genres.filter((genre) => requestedGenres.has(genre.toLowerCase()));
  if (matchedGenres.length) details.push(`matches ${matchedGenres.join(', ')}`);
  if (preferences.maxWeight !== undefined) details.push(`has a complexity rating of ${game.weight}/5`);
  return details.length > 0 ? `Recommended because it ${details.join(' and ')}.` : 'Matches the available game catalog.';
}
