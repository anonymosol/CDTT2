import { z } from 'zod';
import { env } from '../config/env';
import { ApiError } from '../errors';
import { llmClient, type LLMClient } from '../ai/llm/client';
import { reciprocalRankFusion } from '../ai/rag/rrf';
import type { RuleChunk, RulesAnswer } from '../ai/rag/types';
import { PgRulesRepository, type RulesRepository } from '../db/ruleRepository';

const answerSchema = z.object({
  found: z.boolean(),
  answer: z.string().max(2000),
  used_chunk_ids: z.array(z.string().uuid()).max(8),
}).strict();

export type RulesQuestion = {
  gameId: string;
  question: string;
};

export type RulesAnswerer = (request: RulesQuestion) => Promise<RulesAnswer>;

type RulesServiceDependencies = {
  repository: RulesRepository;
  embedQuery: (question: string) => Promise<number[]>;
  generateAnswer: LLMClient['generateRulesAnswer'];
};

const productionDependencies: RulesServiceDependencies = {
  repository: new PgRulesRepository(),
  embedQuery: llmClient.embedQuery,
  generateAnswer: llmClient.generateRulesAnswer,
};

function makeAbstention(
  reasonCode: NonNullable<RulesAnswer['reasonCode']>,
): RulesAnswer {
  return { found: false, answer: '', citations: [], reasonCode };
}

function makeCitation(chunk: RuleChunk) {
  return {
    chunkId: chunk.id,
    gameId: chunk.gameId,
    source: chunk.source,
    sourceUrl: chunk.sourceUrl,
    section: chunk.section,
    sectionTitle: chunk.sectionTitle,
    page: chunk.page,
    snippet: chunk.content.slice(0, 320).trim(),
    documentVersion: chunk.documentVersion,
  };
}

export async function answerRules(
  request: RulesQuestion,
  dependencies: RulesServiceDependencies = productionDependencies,
): Promise<RulesAnswer> {
  const game = await dependencies.repository.getPublishedGame(request.gameId);
  if (!game) {
    throw new ApiError(404, 'GAME_NOT_FOUND', 'The requested game was not found.');
  }

  if (!await dependencies.repository.hasActiveRules(game.id)) {
    return makeAbstention('no_active_rules');
  }

  const queryVector = await dependencies.embedQuery(request.question);
  if (queryVector.length !== env.EMBED_DIM ||
      queryVector.some((value) => !Number.isFinite(value))) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned invalid dimensions.');
  }

  const [lexical, vector] = await Promise.all([
    dependencies.repository.searchLexical(game.id, request.question, 20),
    dependencies.repository.searchVector(game.id, queryVector, 20),
  ]);
  if (vector.length === 0) return makeAbstention('evidence_insufficient');
  const evidence = reciprocalRankFusion([lexical, vector], 8);
  if (evidence.length === 0) return makeAbstention('evidence_insufficient');

  const generated = await dependencies.generateAnswer(game, request.question, evidence);
  const parsed = answerSchema.safeParse(generated);
  if (!parsed.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The rules answer provider returned an invalid answer shape.');
  }

  if (!parsed.data.found) {
    if (parsed.data.answer.trim() || parsed.data.used_chunk_ids.length > 0) {
      throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The rules answer provider returned an invalid abstention.');
    }
    return makeAbstention('evidence_insufficient');
  }

  const availableChunks = new Map(evidence.map((chunk) => [chunk.id, chunk]));
  const selectedIds = [...new Set(parsed.data.used_chunk_ids)];
  if (!parsed.data.answer.trim()) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The rules answer provider referenced invalid evidence.');
  }
  const invalidIds = selectedIds.filter((id) => !availableChunks.has(id));
  if (selectedIds.length === 0 || invalidIds.length === selectedIds.length) {
    return makeAbstention('evidence_insufficient');
  }
  if (invalidIds.length > 0) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The rules answer provider referenced invalid evidence.');
  }
  const selectedChunks = selectedIds
    .map((id) => availableChunks.get(id))
    .filter((chunk): chunk is RuleChunk => chunk !== undefined);

  return {
    found: true,
    answer: parsed.data.answer.trim(),
    citations: selectedChunks.map(makeCitation),
    reasonCode: null,
  };
}
