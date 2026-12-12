import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Gemini LLM adapter', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('LLM_PROVIDER', 'gemini');
    vi.stubEnv('LLM_API_KEY', 'test-only-key');
    vi.stubEnv('LLM_MODEL_FAST', 'gemini-test-fast');
    vi.stubEnv('LLM_MODEL_EMBED', 'gemini-test-embed');
    vi.stubEnv('EMBED_DIM', '3');
    vi.stubEnv('LLM_TIMEOUT_MS', '20000');
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('uses retrieval-specific embedding tasks and keeps the key out of the URL', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ embeddings: [{ values: [0.1, 0.2, 0.3] }] }))
      .mockResolvedValueOnce(jsonResponse({ embeddings: [{ values: [0.4, 0.5, 0.6] }] }));
    const { llmClient } = await import('../src/ai/llm/client.js');

    await expect(llmClient.embedTexts(['rule text'])).resolves.toEqual([[0.1, 0.2, 0.3]]);
    await expect(llmClient.embedQuery('question')).resolves.toEqual([0.4, 0.5, 0.6]);

    const [documentUrl, documentInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [queryUrl, queryInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(documentUrl).toContain('models/gemini-test-embed:batchEmbedContents');
    expect(documentUrl).not.toContain('test-only-key');
    expect(new Headers(documentInit.headers).get('x-goog-api-key')).toBe('test-only-key');
    expect(JSON.parse(documentInit.body as string).requests[0]).toMatchObject({
      model: 'models/gemini-test-embed',
      taskType: 'RETRIEVAL_DOCUMENT',
      outputDimensionality: 3,
    });
    expect(JSON.parse(queryInit.body as string).requests[0].taskType).toBe('RETRIEVAL_QUERY');
    expect(queryUrl).toContain('models/gemini-test-embed:batchEmbedContents');
  });

  it('requests JSON output and returns the model response text', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({
      candidates: [{
        content: { parts: [{ text: '{"found":false,"answer":"","used_chunk_ids":[]}' }] },
      }],
    }));
    const { llmClient } = await import('../src/ai/llm/client.js');

    await expect(llmClient.generateJson('system instructions', 'user input'))
      .resolves.toBe('{"found":false,"answer":"","used_chunk_ids":[]}');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('models/gemini-test-fast:generateContent');
    expect(JSON.parse(init.body as string)).toMatchObject({
      systemInstruction: { parts: [{ text: 'system instructions' }] },
      contents: [{ role: 'user', parts: [{ text: 'user input' }] }],
      generationConfig: { responseMimeType: 'application/json' },
    });
  });

  it('fails with a configuration error when the provider key is missing', async () => {
    vi.stubEnv('LLM_API_KEY', '');
    vi.stubEnv('OPENAI_API_KEY', '');
    const { llmClient } = await import('../src/ai/llm/client.js');

    await expect(llmClient.embedTexts(['rule text']))
      .rejects.toMatchObject({ status: 503, code: 'AI_NOT_CONFIGURED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
