import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { env } from '../../config/env';
import { ApiError } from '../../errors';
import type { RuleChunk, RuleGame } from '../rag/types';
import {
  embedTexts as embedWithOpenAI,
  generateJson as generateJsonWithOpenAI,
} from '../rag/openai';
import {
  embedQuery as embedQueryWithGemini,
  embedTexts as embedWithGemini,
  generateJson as generateJsonWithGemini,
} from './gemini';

const prompt = readFile(
  resolve(__dirname, '..', 'prompts', 'answer_rules.v1.md'),
  'utf8',
);

const answerSchema = z.object({
  found: z.boolean(),
  answer: z.string().max(2000),
  used_chunk_ids: z.array(z.string().uuid()).max(8),
}).strict();

const provider = env.LLM_PROVIDER === 'gemini'
  ? {
      embedTexts: embedWithGemini,
      embedQuery: embedQueryWithGemini,
      generateJson: generateJsonWithGemini,
    }
  : {
      embedTexts: embedWithOpenAI,
      embedQuery: async (text: string) => {
        const [embedding] = await embedWithOpenAI([text]);
        if (!embedding) {
          throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned no query vector.');
        }
        return embedding;
      },
      generateJson: generateJsonWithOpenAI,
    };

async function generateRulesAnswer(
  game: RuleGame,
  question: string,
  chunks: RuleChunk[],
) {
  const systemPrompt = await prompt;
  const content = await provider.generateJson(systemPrompt, JSON.stringify({
    game: game.name,
    question,
    evidence: chunks.map((chunk) => ({
      id: chunk.id,
      section: chunk.section,
      sectionTitle: chunk.sectionTitle,
      content: chunk.content,
    })),
  }));

  let candidate: unknown;
  try {
    candidate = JSON.parse(content);
  } catch {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned invalid JSON.');
  }
  const parsed = answerSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned an invalid answer shape.');
  }
  return parsed.data;
}

export const llmClient = {
  ...provider,
  generateRulesAnswer,
};

export type LLMClient = typeof llmClient;
