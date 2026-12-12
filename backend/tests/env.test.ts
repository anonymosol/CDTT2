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
      LLM_PROVIDER: 'openai',
      LLM_MODEL_FAST: 'gpt-4o-mini',
      LLM_MODEL_EMBED: 'text-embedding-3-small',
      EMBED_DIM: 1536,
      OPENAI_EMBEDDING_MODEL: 'text-embedding-3-small',
      OPENAI_EMBEDDING_DIMENSIONS: 1536,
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
    });

    expect(result).toMatchObject({
      LLM_PROVIDER: 'gemini',
      LLM_API_KEY: 'test-key',
      LLM_MODEL_FAST: 'gemini-fast',
      LLM_MODEL_EMBED: 'gemini-embedding-001',
      EMBED_DIM: 768,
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

  it('rejects unsupported AI providers', () => {
    const result = environmentSchema.safeParse({ LLM_PROVIDER: 'unknown' });

    expect(result.success).toBe(false);
  });
});
