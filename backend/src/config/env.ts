import 'dotenv/config';
import { z } from 'zod';

function validOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      url.origin !== 'null' &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  FRONTEND_ORIGIN: z.string()
    .default('http://localhost:5173,http://127.0.0.1:5173')
    .transform((value, context) => {
      const origins = value.split(',').map((origin) => origin.trim()).filter(Boolean);
      if (origins.length === 0 || origins.some((origin) => !validOrigin(origin))) {
        context.addIssue({ code: 'custom', message: 'FRONTEND_ORIGIN must contain valid comma-separated URLs.' });
        return z.NEVER;
      }
      return [...new Set(origins.map((origin) => new URL(origin).origin))];
    }),
  ADMIN_EMAILS: z.string().default('').transform((value, context) => {
    const emails = value.split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
    if (emails.some((email) => !z.string().email().safeParse(email).success)) {
      context.addIssue({ code: 'custom', message: 'ADMIN_EMAILS must contain valid comma-separated email addresses.' });
      return z.NEVER;
    }
    return [...new Set(emails)];
  }),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  LLM_PROVIDER: z.literal('gemini').default('gemini'),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL_FAST: z.string().min(1).default('gemini-2.5-flash'),
  LLM_MODEL_EMBED: z.string().min(1).default('gemini-embedding-001'),
  EMBED_DIM: z.coerce.number().int().min(1).max(8192).default(768),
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
  COOKIE_SECURE: configuration.COOKIE_SECURE === undefined
    ? configuration.NODE_ENV === 'production'
    : configuration.COOKIE_SECURE === 'true',
  LLM_API_KEY: configuration.LLM_API_KEY?.trim() || undefined,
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
