import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { ApiError } from '../errors';
import { llmClient } from '../ai/llm/client';
import { buildDatabaseQuery, parseDatabaseQueryPlan } from '../ai/database/queryPlan';
import { PgAssistantQueryRepository, type AssistantQueryRepository } from '../db/assistantQueryRepository';

const prompt = readFile(
  resolve(__dirname, '..', 'ai', 'prompts', 'database_query.v1.md'),
  'utf8',
);
const answerPrompt = readFile(
  resolve(__dirname, '..', 'ai', 'prompts', 'database_answer.v1.md'),
  'utf8',
);
const answerSchema = z.object({ answer: z.string().trim().min(1).max(2000) }).strict();

export type DatabaseAssistantResult =
  | { supported: false; reason: string }
  | {
      supported: true;
      target: string;
      filters: Record<string, unknown>;
      limit: number;
      returnedCount: number;
      answer: string;
      items: Record<string, unknown>[];
    };

export type DatabaseAssistantAnswerer = (question: string) => Promise<DatabaseAssistantResult>;

type DatabaseAssistantDependencies = {
  generateJson: typeof llmClient.generateJson;
  repository: AssistantQueryRepository;
};

const productionDependencies: DatabaseAssistantDependencies = {
  generateJson: llmClient.generateJson,
  repository: new PgAssistantQueryRepository(),
};

export async function answerDatabaseQuestion(
  question: string,
  dependencies: DatabaseAssistantDependencies = productionDependencies,
): Promise<DatabaseAssistantResult> {
  let content: string;
  try {
    content = await dependencies.generateJson(await prompt, JSON.stringify({ question }));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'AI_PROVIDER_UNAVAILABLE', 'The database assistant provider is unavailable.');
  }

  const plan = parseDatabaseQueryPlan(content);
  if (!plan.supported) return plan;

  const query = buildDatabaseQuery(plan);
  const items = await dependencies.repository.execute(query);
  if (items.length === 0) {
    return {
      supported: true,
      target: plan.target,
      filters: plan.filters,
      limit: plan.limit,
      returnedCount: 0,
      answer: 'Không tìm thấy dữ liệu phù hợp trong phạm vi được phép truy vấn.',
      items,
    };
  }

  let answerContent: string;
  try {
    answerContent = await dependencies.generateJson(await answerPrompt, JSON.stringify({
      question,
      target: plan.target,
      filters: plan.filters,
      rows: items,
    }));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'AI_PROVIDER_UNAVAILABLE', 'The database assistant provider is unavailable.');
  }
  let answerCandidate: unknown;
  try {
    answerCandidate = JSON.parse(answerContent);
  } catch {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned an invalid answer.');
  }
  const parsedAnswer = answerSchema.safeParse(answerCandidate);
  if (!parsedAnswer.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned an invalid answer shape.');
  }

  return {
    supported: true,
    target: plan.target,
    filters: plan.filters,
    limit: plan.limit,
    returnedCount: items.length,
    answer: parsedAnswer.data.answer,
    items,
  };
}
