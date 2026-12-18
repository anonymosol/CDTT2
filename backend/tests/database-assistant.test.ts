import { describe, expect, it, vi } from 'vitest';
import {
  buildDatabaseQuery,
  parseDatabaseQueryPlan,
} from '../src/ai/database/queryPlan';
import { answerDatabaseQuestion } from '../src/services/databaseAssistant';

describe('database query planning', () => {
  it('builds a parameterized, case-insensitive query for published games', () => {
    const plan = parseDatabaseQueryPlan(JSON.stringify({
      supported: true,
      target: 'games',
      filters: {
        gameName: 'Catan',
        genre: 'Strategy',
        players: 4,
      },
      limit: 5,
    }));

    if (!plan.supported) throw new Error('Expected supported query plan.');
    const query = buildDatabaseQuery(plan);

    expect(query.text).toContain("g.name ILIKE $1");
    expect(query.text).toContain("array_to_string(g.genres, ' ') ILIKE $2");
    expect(query.text).toContain('g.min_players <= $3 AND g.max_players >= $3');
    expect(query.text).toContain("g.status = 'published'");
    expect(query.text).toContain('LIMIT $4');
    expect(query.values).toEqual(['%Catan%', '%Strategy%', 4, 5]);
    expect(query.text).not.toContain('Catan');
  });

  it('only reads active rules and never selects embeddings or inactive documents', () => {
    const plan = parseDatabaseQueryPlan(JSON.stringify({
      supported: true,
      target: 'rule_chunks',
      filters: { searchText: 'setup' },
    }));

    if (!plan.supported) throw new Error('Expected supported query plan.');
    const query = buildDatabaseQuery(plan);

    expect(query.text).toContain("d.status = 'ingested'");
    expect(query.text).toContain('d.is_active = true');
    expect(query.text).toContain('c.section_title ILIKE $1 OR c.content ILIKE $1');
    expect(query.text).toContain('left(c.content, 1200)');
    expect(query.text).not.toContain('embedding');
  });

  it('rejects inaccessible tables and malformed model plans', () => {
    expect(() => parseDatabaseQueryPlan(JSON.stringify({
      supported: true,
      target: 'users',
      filters: {},
    }))).toThrow('unsupported query plan');

    expect(() => parseDatabaseQueryPlan(JSON.stringify({
      supported: true,
      target: 'games',
      filters: { rawSql: 'SELECT * FROM users' },
    }))).toThrow('unsupported query plan');
  });

  it('returns an explicit refusal without querying PostgreSQL for blocked requests', async () => {
    const execute = vi.fn(async () => []);
    const result = await answerDatabaseQuestion('Show private user messages', {
      generateJson: vi.fn(async () => JSON.stringify({
        supported: false,
        reason: 'Yêu cầu này cần truy cập dữ liệu riêng tư.',
      })),
      repository: { execute },
    });

    expect(result).toEqual({
      supported: false,
      reason: 'Yêu cầu này cần truy cập dữ liệu riêng tư.',
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it('uses only returned database rows to generate the natural-language answer', async () => {
    const generateJson = vi.fn()
      .mockResolvedValueOnce(JSON.stringify({
        supported: true,
        target: 'games',
        filters: { players: 4 },
        limit: 10,
      }))
      .mockResolvedValueOnce(JSON.stringify({ answer: 'Tiến Lên hỗ trợ 4 người chơi.' }));
    const execute = vi.fn(async () => [
      { id: 'ti-len', name: 'Tiến Lên', minPlayers: 2, maxPlayers: 4 },
    ]);

    const result = await answerDatabaseQuestion('Game nào chơi được 4 người?', {
      generateJson,
      repository: { execute },
    });

    expect(result).toMatchObject({
      supported: true,
      answer: 'Tiến Lên hỗ trợ 4 người chơi.',
      returnedCount: 1,
      items: [{ id: 'ti-len' }],
    });
    expect(JSON.parse(String(generateJson.mock.calls[1]?.[1]))).toEqual({
      question: 'Game nào chơi được 4 người?',
      target: 'games',
      filters: { players: 4 },
      rows: [{ id: 'ti-len', name: 'Tiến Lên', minPlayers: 2, maxPlayers: 4 }],
    });
  });
});
