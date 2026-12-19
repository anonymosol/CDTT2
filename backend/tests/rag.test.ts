import { strict as assert } from 'node:assert';
import { describe, expect, it, vi } from 'vitest';
import { chunkMarkdown } from '../src/ai/rag/chunkMarkdown';
import { reciprocalRankFusion } from '../src/ai/rag/rrf';
import { env } from '../src/config/env';
import { answerRules } from '../src/services/rules';
import { loadRegisteredSourceLicense } from '../src/ai/rag/ingest/ingestMarkdown';
import type { RuleChunk, RuleGame } from '../src/ai/rag/types';
import type { RulesRepository } from '../src/db/ruleRepository';

const chunk: RuleChunk = {
  id: '39b4a56e-e134-4562-822f-4dc86013a5b1',
  gameId: 'ti-len',
  content: 'Quân 2 là quân cao nhất.',
  section: '4.1',
  sectionTitle: '4.1 Thứ tự quân bài',
  page: null,
  source: 'ti-len.md',
  sourceUrl: 'https://example.com/ti-len',
  documentVersion: 1,
};

const game: RuleGame = { id: 'ti-len', name: 'Tiến Lên' };

function createRepository(overrides: Partial<RulesRepository> = {}): RulesRepository {
  return {
    getPublishedGame: vi.fn(async () => game),
    hasActiveRules: vi.fn(async () => true),
    searchLexical: vi.fn(async () => [chunk]),
    searchVector: vi.fn(async () => [chunk]),
    ...overrides,
  };
}

describe('Markdown rule chunking', () => {
  it('keeps numbered heading anchors and does not invent page numbers', () => {
    const chunks = chunkMarkdown([
      '# Game',
      'Intro text is not treated as a rule section.',
      '## 4. Rules',
      'General rule.',
      '### 4.1 Card order',
      'The two is highest.',
    ].join('\n\n'));

    assert.deepEqual(chunks.map(({ section, sectionTitle }) => [section, sectionTitle]), [
      ['4', '4. Rules'],
      ['4.1', '4.1 Card order'],
    ]);
    assert.ok(chunks.every((item) => item.content.length > 0));
  });

  it('rejects unnumbered or overly deep section headings', () => {
    expect(() => chunkMarkdown('## FAQ\nQuestion and answer.')).toThrow(
      'must start with a numbered section anchor',
    );
    expect(() => chunkMarkdown('#### 4.1.1 Unsupported heading\nContent.')).toThrow(
      'supports numbered section headings up to level 3',
    );
  });
});

describe('rules source registry', () => {
  it('only accepts local rule files with a matching reviewed source row', async () => {
    const license = await loadRegisteredSourceLicense(
      'ti-len',
      'https://en.wikipedia.org/wiki/Ti%E1%BA%BFn_l%C3%AAn',
    );
    expect(license).toContain('CC BY-SA 4.0');

    const userProvided = await loadRegisteredSourceLicense(
      'the-secret-neighbor',
      'https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=The%20Secret%20Neighbor',
    );
    expect(userProvided).toContain('not independently verified');

    await expect(loadRegisteredSourceLicense(
      'crazy-eights',
      'https://en.wikipedia.org/wiki/Crazy_Eights',
    )).rejects.toThrow('No reviewed license registry row exists');
  });
});

describe('reciprocal rank fusion', () => {
  it('combines lexical and vector rankings without duplicate chunks', () => {
    const fused = reciprocalRankFusion([
      [{ id: 'lexical-first' }, { id: 'shared' }],
      [{ id: 'shared' }, { id: 'vector-second' }],
    ], 3);

    assert.deepEqual(fused.map((item) => item.id), ['shared', 'lexical-first', 'vector-second']);
  });
});

describe('rules answer service', () => {
  it('returns citations from retrieved records, with a nullable Markdown page', async () => {
    const repository = createRepository();
    const generateAnswer = vi.fn(async () => ({
      found: true,
      answer: 'Quân 2 là quân cao nhất.',
      used_chunk_ids: [chunk.id],
    }));

    const result = await answerRules(
      { gameId: 'ti-len', question: 'Quân nào cao nhất?' },
      {
        repository,
        embedQuery: async () => Array(env.EMBED_DIM).fill(0.1),
        generateAnswer,
      },
    );

    expect(result).toEqual({
      found: true,
      answer: 'Quân 2 là quân cao nhất.',
      citations: [{
        chunkId: chunk.id,
        gameId: 'ti-len',
        source: 'ti-len.md',
        sourceUrl: 'https://example.com/ti-len',
        section: '4.1',
        sectionTitle: '4.1 Thứ tự quân bài',
        page: null,
        snippet: 'Quân 2 là quân cao nhất.',
        documentVersion: 1,
      }],
      reasonCode: null,
    });
  });

  it('abstains without active rules and does not call providers', async () => {
    const repository = createRepository({
      hasActiveRules: vi.fn(async () => false),
    });
    const embedQuery = vi.fn(async () => Array(env.EMBED_DIM).fill(0.1));
    const generateAnswer = vi.fn(async () => ({
      found: true,
      answer: 'should not be called',
      used_chunk_ids: [chunk.id],
    }));

    const result = await answerRules(
      { gameId: 'ti-len', question: 'Quân nào cao nhất?' },
      { repository, embedQuery, generateAnswer },
    );

    expect(result).toEqual({
      found: false,
      answer: '',
      citations: [],
      reasonCode: 'no_active_rules',
    });
    expect(embedQuery).not.toHaveBeenCalled();
    expect(generateAnswer).not.toHaveBeenCalled();
  });

  it('does not answer from uncalibrated lexical-only matches', async () => {
    const repository = createRepository({
      searchVector: vi.fn(async () => []),
    });
    const generateAnswer = vi.fn(async () => ({
      found: true,
      answer: 'should not be called',
      used_chunk_ids: [chunk.id],
    }));

    const result = await answerRules(
      { gameId: 'ti-len', question: 'Quân nào cao nhất?' },
      {
        repository,
        embedQuery: async () => Array(env.EMBED_DIM).fill(0.1),
        generateAnswer,
      },
    );

    expect(result.reasonCode).toBe('evidence_insufficient');
    expect(generateAnswer).not.toHaveBeenCalled();
  });

  it('abstains when the model does not cite any retrieved chunk', async () => {
    const generateAnswer = vi.fn(async () => ({
      found: true,
      answer: 'Unsupported answer.',
      used_chunk_ids: ['d125f0a8-7259-4478-b05d-c410c25ee0a4'],
    }));

    const result = await answerRules(
      { gameId: 'ti-len', question: 'Quân nào cao nhất?' },
      {
        repository: createRepository(),
        embedQuery: async () => Array(env.EMBED_DIM).fill(0.1),
        generateAnswer,
      },
    );

    expect(result).toEqual({
      found: false,
      answer: '',
      citations: [],
      reasonCode: 'evidence_insufficient',
    });
  });

  it('returns 404 for an unpublished or unknown game', async () => {
    await expect(answerRules(
      { gameId: 'unknown-game', question: 'Question?' },
      {
        repository: createRepository({ getPublishedGame: vi.fn(async () => undefined) }),
        embedQuery: async () => Array(env.EMBED_DIM).fill(0.1),
        generateAnswer: vi.fn(),
      },
    )).rejects.toMatchObject({ status: 404, code: 'GAME_NOT_FOUND' });
  });
});
