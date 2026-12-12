import { z } from 'zod';
import { env } from '../../config/env';
import { ApiError } from '../../errors';

const openAiUrl = 'https://api.openai.com/v1';

function requireApiKey(): string {
  if (env.LLM_PROVIDER !== 'openai' || !env.LLM_API_KEY) {
    throw new ApiError(
      503,
      'AI_NOT_CONFIGURED',
      'The configured AI provider is not ready.',
    );
  }
  return env.LLM_API_KEY;
}

async function postOpenAi(path: string, body: unknown): Promise<unknown> {
  const apiKey = requireApiKey();
  let response: Response;

  try {
    response = await fetch(`${openAiUrl}/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(
      502,
      'AI_PROVIDER_UNAVAILABLE',
      'The configured AI provider is unavailable.',
    );
  }

  if (!response.ok) {
    const status = response.status === 429 ? 503 : 502;
    const code = response.status === 429 ? 'AI_PROVIDER_QUOTA' : 'AI_PROVIDER_ERROR';
    throw new ApiError(status, code, 'The configured AI provider could not process the request.');
  }

  try {
    return await response.json();
  } catch {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned invalid data.');
  }
}

const embeddingResponseSchema = z.object({
  data: z.array(z.object({
    index: z.number().int().nonnegative(),
    embedding: z.array(z.number().finite()),
  })),
});

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const payload = await postOpenAi('embeddings', {
    model: env.LLM_MODEL_EMBED,
    dimensions: env.EMBED_DIM,
    input: texts,
  });
  const parsed = embeddingResponseSchema.safeParse(payload);

  if (!parsed.success || parsed.data.data.length !== texts.length) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned invalid data.');
  }

  const embeddings: number[][] = Array.from({ length: texts.length });
  for (const item of parsed.data.data) {
    if (item.index >= texts.length || embeddings[item.index] !== undefined ||
        item.embedding.length !== env.EMBED_DIM) {
      throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned invalid dimensions.');
    }
    embeddings[item.index] = item.embedding;
  }

  if (embeddings.some((embedding) => embedding === undefined)) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned incomplete data.');
  }
  return embeddings;
}

const chatResponseSchema = z.object({
  choices: z.array(z.object({
    message: z.object({ content: z.string().nullable() }),
  })).min(1),
});

export async function generateJson(systemPrompt: string, userPrompt: string): Promise<string> {
  const payload = await postOpenAi('chat/completions', {
    model: env.LLM_MODEL_FAST,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });
  const response = chatResponseSchema.safeParse(payload);
  if (!response.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned invalid data.');
  }
  const content = response.data.choices[0].message.content;
  if (!content) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned an empty response.');
  }

  return content;
}
