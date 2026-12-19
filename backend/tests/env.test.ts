import { describe, expect, it } from 'vitest';
import { environmentSchema } from '../src/config/env';

describe('environment configuration', () => {
  it('provides local PostgreSQL connection defaults', () => {
    const result = environmentSchema.parse({});

    expect(result).toMatchObject({
      DATABASE_HOST: '127.0.0.1',
      DATABASE_PORT: 5433,
      DATABASE_NAME: 'boardgame_advisor',
      DATABASE_USER: 'boardgame_app',
      FRONTEND_ORIGIN: ['http://localhost:5173', 'http://127.0.0.1:5173'],
      ADMIN_EMAILS: [],
      COOKIE_SECURE: false,
      LLM_PROVIDER: 'gemini',
      LLM_MODEL_FAST: 'gemini-2.5-flash',
      LLM_MODEL_EMBED: 'gemini-embedding-001',
      EMBED_DIM: 768,
    });
  });

  it('accepts Gemini and maps the generic PostgreSQL environment names', () => {
    const result = environmentSchema.parse({
      LLM_PROVIDER: 'gemini',
      LLM_API_KEY: 'test-key',
      LLM_MODEL_FAST: 'gemini-fast',
      LLM_MODEL_EMBED: 'gemini-embedding-001',
      EMBED_DIM: '768',
      POSTGRES_DB: 'boardgame_test',
      POSTGRES_USER: 'boardgame_test_user',
      POSTGRES_PASSWORD: 'test-password',
      POSTGRES_PORT: '5434',
      ADMIN_EMAILS: ' Admin@Example.com,owner@example.com ',
      COOKIE_SECURE: 'true',
      FRONTEND_ORIGIN: 'http://localhost:5173,http://127.0.0.1:5173',
    });

    expect(result).toMatchObject({
      LLM_PROVIDER: 'gemini',
      LLM_API_KEY: 'test-key',
      LLM_MODEL_FAST: 'gemini-fast',
      LLM_MODEL_EMBED: 'gemini-embedding-001',
      EMBED_DIM: 768,
      ADMIN_EMAILS: ['admin@example.com', 'owner@example.com'],
      COOKIE_SECURE: true,
      DATABASE_NAME: 'boardgame_test',
      DATABASE_USER: 'boardgame_test_user',
      DATABASE_PASSWORD: 'test-password',
      DATABASE_PORT: 5434,
    });
  });

  it('validates PostgreSQL port values', () => {
    const result = environmentSchema.safeParse({ DATABASE_PORT: '70000' });

    expect(result.success).toBe(false);
  });

  it('rejects malformed administrator allowlists and frontend origins', () => {
    const invalidAdmin = environmentSchema.safeParse({ ADMIN_EMAILS: 'not-an-email' });
    const invalidOrigin = environmentSchema.safeParse({ FRONTEND_ORIGIN: 'localhost:5173' });

    expect(invalidAdmin.success).toBe(false);
    expect(invalidOrigin.success).toBe(false);
  });

  it('rejects unsupported AI providers', () => {
    const result = environmentSchema.safeParse({ LLM_PROVIDER: 'openai' });

    expect(result.success).toBe(false);
  });
});
