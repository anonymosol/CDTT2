import { z } from 'zod';
import { env } from '../../config/env';
import { ApiError } from '../../errors';

const geminiUrl = 'https://generativelanguage.googleapis.com/v1beta';

function requireApiKey(): string {
  if (env.LLM_PROVIDER !== 'gemini' || !env.LLM_API_KEY) {
    throw new ApiError(503, 'AI_NOT_CONFIGURED', 'The configured AI provider is not ready.');
  }
  return env.LLM_API_KEY;
}

async function postGemini(path: string, body: unknown): Promise<unknown> {
  const apiKey = requireApiKey();
  let response: Response;
  try {
    response = await fetch(`${geminiUrl}/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(502, 'AI_PROVIDER_UNAVAILABLE', 'The configured AI provider is unavailable.');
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
  embeddings: z.array(z.object({
    values: z.array(z.number().finite()),
  })),
});

type EmbeddingTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

async function embed(texts: string[], taskType: EmbeddingTask): Promise<number[][]> {
  if (texts.length === 0) return [];
  const model = encodeURIComponent(env.LLM_MODEL_EMBED.replace(/^models\//, ''));
  const payload = await postGemini(`models/${model}:batchEmbedContents`, {
    requests: texts.map((text) => ({
      model: `models/${env.LLM_MODEL_EMBED.replace(/^models\//, '')}`,
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: env.EMBED_DIM,
    })),
  });
  const parsed = embeddingResponseSchema.safeParse(payload);

  if (!parsed.success || parsed.data.embeddings.length !== texts.length) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned invalid data.');
  }

  const embeddings = parsed.data.embeddings.map(({ values }) => values);
  if (embeddings.some((values) => values.length !== env.EMBED_DIM)) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned invalid dimensions.');
  }
  return embeddings;
}

export function embedTexts(texts: string[]): Promise<number[][]> {
  return embed(texts, 'RETRIEVAL_DOCUMENT');
}

export async function embedQuery(text: string): Promise<number[]> {
  const [embedding] = await embed([text], 'RETRIEVAL_QUERY');
  if (!embedding) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The embedding provider returned no query vector.');
  }
  return embedding;
}

const generateContentSchema = z.object({
  candidates: z.array(z.object({
    content: z.object({
      parts: z.array(z.object({ text: z.string().optional() })),
    }),
  })).min(1),
});

export async function generateJson(systemPrompt: string, userPrompt: string): Promise<string> {
  const model = encodeURIComponent(env.LLM_MODEL_FAST.replace(/^models\//, ''));
  const payload = await postGemini(`models/${model}:generateContent`, {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
    },
  });
  const parsed = generateContentSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned invalid data.');
  }
  const content = parsed.data.candidates[0].content.parts
    .map((part) => part.text ?? '')
    .join('')
    .trim();
  if (!content) {
    throw new ApiError(502, 'AI_INVALID_RESPONSE', 'The AI provider returned an empty response.');
  }
  return content;
}
