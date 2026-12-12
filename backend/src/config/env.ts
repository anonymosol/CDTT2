import 'dotenv/config';
import { z } from 'zod';

export const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().min(1).default('gpt-4o-mini'),
  OPENAI_EMBEDDING_MODEL: z.string().min(1).default('text-embedding-3-small'),
  OPENAI_EMBEDDING_DIMENSIONS: z.coerce.number().int().min(1).max(8192).default(1536),
  LLM_PROVIDER: z.enum(['openai', 'gemini']).default('openai'),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL_FAST: z.string().min(1).optional(),
  LLM_MODEL_EMBED: z.string().min(1).optional(),
  EMBED_DIM: z.coerce.number().int().min(1).max(8192).optional(),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1).max(120000).default(20000),
  DATABASE_HOST: z.string().min(1).optional(),
  DATABASE_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  DATABASE_NAME: z.string().min(1).optional(),
  DATABASE_USER: z.string().min(1).optional(),
  DATABASE_PASSWORD: z.string().optional(),
  POSTGRES_DB: z.string().min(1).optional(),
  POSTGRES_USER: z.string().min(1).optional(),
  POSTGRES_PASSWORD: z.string().optional(),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).optional(),
}).transform((configuration) => ({
  ...configuration,
  LLM_API_KEY: configuration.LLM_API_KEY?.trim() || configuration.OPENAI_API_KEY,
  LLM_MODEL_FAST: configuration.LLM_MODEL_FAST ?? configuration.OPENAI_MODEL,
  LLM_MODEL_EMBED: configuration.LLM_MODEL_EMBED ?? configuration.OPENAI_EMBEDDING_MODEL,
  EMBED_DIM: configuration.EMBED_DIM ?? configuration.OPENAI_EMBEDDING_DIMENSIONS,
  DATABASE_HOST: configuration.DATABASE_HOST ?? '127.0.0.1',
  DATABASE_PORT: configuration.DATABASE_PORT ?? configuration.POSTGRES_PORT ?? 5433,
  DATABASE_NAME: configuration.DATABASE_NAME ?? configuration.POSTGRES_DB ?? 'boardgame_advisor',
  DATABASE_USER: configuration.DATABASE_USER ?? configuration.POSTGRES_USER ?? 'boardgame_app',
  DATABASE_PASSWORD: configuration.DATABASE_PASSWORD?.trim() || configuration.POSTGRES_PASSWORD,
}));

const parsed = environmentSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Biến môi trường không hợp lệ:\n${details}`);
}

export const env = parsed.data;
