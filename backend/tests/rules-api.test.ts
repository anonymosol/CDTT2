import { strict as assert } from 'node:assert';
import { describe, it, vi } from 'vitest';
import { createApp } from '../src/app';
import type { RulesAnswer } from '../src/ai/rag/types';
import type { RulesQuestion } from '../src/services/rules';

const answer: RulesAnswer = {
  found: false,
  answer: '',
  citations: [],
  reasonCode: 'no_active_rules',
};

async function postRules(
  body: unknown,
  answerer = vi.fn(async (_request: RulesQuestion) => answer),
) {
  const server = createApp([], answerer).listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Unable to determine test server address');
    const response = await fetch(`http://127.0.0.1:${address.port}/api/rules/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      body: await response.json() as Record<string, unknown>,
      answerer,
    };
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

describe('POST /api/rules/ask', () => {
  it('requires explicit consent before processing a question', async () => {
    const response = await postRules({ gameId: 'ti-len', question: 'Quân nào cao nhất?' });

    assert.equal(response.status, 400);
    assert.equal(response.answerer.mock.calls.length, 0);
  });

  it('passes validated consented questions to the RAG service', async () => {
    const response = await postRules({
      gameId: 'ti-len',
      question: '  Quân nào cao nhất?  ',
      privacyConsent: true,
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, answer);
    assert.deepEqual(response.answerer.mock.calls[0][0], {
      gameId: 'ti-len',
      question: 'Quân nào cao nhất?',
    });
  });

  it('rejects malformed game IDs and unexpected request fields', async () => {
    const response = await postRules({
      gameId: 'Tiến Lên',
      question: 'Question?',
      privacyConsent: true,
      userId: 'client-controlled',
    });

    assert.equal(response.status, 400);
    assert.equal(response.answerer.mock.calls.length, 0);
  });
});
