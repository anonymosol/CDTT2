import { strict as assert } from 'node:assert';
import { describe, it, vi } from 'vitest';
import { createApp } from '../src/app';
import type { DatabaseAssistantResult } from '../src/services/databaseAssistant';

const result: DatabaseAssistantResult = {
  supported: true,
  target: 'games',
  filters: { players: 4 },
  limit: 10,
  returnedCount: 1,
  answer: 'Tiến Lên hỗ trợ 4 người chơi.',
  items: [{ id: 'ti-len', name: 'Tiến Lên' }],
};

async function postQuery(body: unknown) {
  const answerer = vi.fn(async (_question: string) => result);
  const server = createApp([], undefined, answerer).listen(0);
  try {
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Unable to determine test server address');
    const response = await fetch(`http://127.0.0.1:${address.port}/api/assistant/query`, {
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

describe('POST /api/assistant/query', () => {
  it('requires explicit consent before sending a question to Gemini', async () => {
    const response = await postQuery({ question: 'Game nào chơi được 4 người?' });

    assert.equal(response.status, 400);
    assert.equal(response.answerer.mock.calls.length, 0);
  });

  it('passes a validated consented question to the query planner', async () => {
    const response = await postQuery({
      question: '  Game nào chơi được 4 người?  ',
      privacyConsent: true,
    });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body, result);
    assert.deepEqual(response.answerer.mock.calls[0][0], 'Game nào chơi được 4 người?');
  });

  it('rejects additional client-supplied query or identity fields', async () => {
    const response = await postQuery({
      question: 'Show private data',
      privacyConsent: true,
      userId: 'client-controlled',
      sql: 'SELECT * FROM users',
    });

    assert.equal(response.status, 400);
    assert.equal(response.answerer.mock.calls.length, 0);
  });
});
