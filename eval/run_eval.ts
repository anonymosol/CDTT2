import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  filterGames,
  preferencesSchema,
  type Preferences,
} from '../backend/src/services/recommendation';
import { loadGames } from '../backend/src/services/gameCatalog';

type EvalQuestion = {
  id: string;
  preferences: Preferences;
  expectedGameIds: string[];
  forbiddenGameIds: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === 'string' && item.length > 0);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function parseQuestions(input: unknown): EvalQuestion[] {
  if (!isUnknownArray(input) || input.length === 0) {
    throw new Error('Evaluation dataset is empty; add reviewed cases to eval/questions.json.');
  }

  return input.map((value, index) => {
    if (!isRecord(value) || typeof value.id !== 'string' || value.id.trim().length === 0) {
      throw new Error(`Evaluation case ${index + 1} must have a non-empty ID.`);
    }

    const preferences = preferencesSchema.safeParse(value.preferences);
    if (!preferences.success) {
      throw new Error(`Evaluation case "${value.id}" has invalid preferences.`);
    }

    const expectedGameIds = value.expectedGameIds;
    if (!isNonEmptyStringArray(expectedGameIds)) {
      throw new Error(`Evaluation case "${value.id}" must have expectedGameIds.`);
    }

    const forbiddenGameIds = value.forbiddenGameIds ?? [];
    if (!isStringArray(forbiddenGameIds)) {
      throw new Error(`Evaluation case "${value.id}" has invalid forbiddenGameIds.`);
    }

    return {
      id: value.id,
      preferences: preferences.data,
      expectedGameIds,
      forbiddenGameIds,
    };
  });
}

const questionsPath = resolve(process.cwd(), '..', 'eval', 'questions.json');
const outputDirectory = resolve(process.cwd(), '..', 'eval', 'results');
const input: unknown = JSON.parse(readFileSync(questionsPath, 'utf8'));
const questions = parseQuestions(input);
const games = loadGames();

const results = questions.map((question) => {
  const candidates = filterGames(games, question.preferences, 5);
  const candidateIds = new Set(candidates.map((game) => game.id));
  const hit = question.expectedGameIds.some((id) => candidateIds.has(id));
  const constraintViolations = candidates.filter((game) =>
    question.preferences.players !== undefined &&
      (question.preferences.players < game.minPlayers || question.preferences.players > game.maxPlayers) ||
    question.preferences.maxDuration !== undefined &&
      game.maxPlayTime > question.preferences.maxDuration ||
    question.preferences.maxWeight !== undefined &&
      game.weight > question.preferences.maxWeight ||
    question.preferences.genres !== undefined &&
      question.preferences.genres.length > 0 &&
      !game.genres.some((genre) => question.preferences.genres?.some(
        (requested) => requested.toLowerCase() === genre.toLowerCase(),
      )),
  ).map((game) => game.id);
  const forbiddenRecommendations = candidates
    .filter((game) => question.forbiddenGameIds.includes(game.id))
    .map((game) => game.id);

  return {
    id: question.id,
    hitAt5: hit,
    candidateIds: [...candidateIds],
    constraintViolations,
    forbiddenRecommendations,
  };
});

const hitCount = results.filter((result) => result.hitAt5).length;
const violationCount = results.reduce(
  (count, result) => count + result.constraintViolations.length + result.forbiddenRecommendations.length,
  0,
);
const report = {
  generatedAt: new Date().toISOString(),
  cases: results.length,
  hitAt5: hitCount / results.length,
  constraintAndForbiddenViolations: violationCount,
  results,
};

mkdirSync(outputDirectory, { recursive: true });
writeFileSync(resolve(outputDirectory, 'latest.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`Cases: ${report.cases}`);
console.log(`Hit@5: ${(report.hitAt5 * 100).toFixed(1)}%`);
console.log(`Constraint/forbidden violations: ${report.constraintAndForbiddenViolations}`);
console.log('Report: eval/results/latest.json');
