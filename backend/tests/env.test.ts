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
    });
  });

  it('validates PostgreSQL port values', () => {
    const result = environmentSchema.safeParse({ DATABASE_PORT: '70000' });

    expect(result.success).toBe(false);
  });
});
