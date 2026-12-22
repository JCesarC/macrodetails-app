import { describe, expect, it, vi } from 'vitest';
import { EmbeddingRequestError } from '../domain/embedding-provider.js';
import { RETRY_POLICIES } from './retry-policy.js';
import { VoyageEmbeddingProvider } from './voyage-embedding-provider.js';

const DIMENSIONS = 3;

function okResponse(vectors: number[][]) {
  const data = vectors.map((embedding, index) => ({ index, embedding })).reverse();
  return new Response(JSON.stringify({ data, usage: { total_tokens: 1 } }), { status: 200 });
}

function providerWith(fetch: ReturnType<typeof vi.fn>, sleep = vi.fn(async () => {})) {
  const provider = new VoyageEmbeddingProvider({
    apiKey: 'test-key',
    baseUrl: 'https://ai.example.com/v1/',
    model: 'voyage-4',
    dimensions: DIMENSIONS,
    fetch: fetch as unknown as typeof globalThis.fetch,
    sleep,
  });
  return { provider, sleep };
}

function stalledFetch(_url: string, init: RequestInit) {
  return new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
  });
}

function sentBody(fetch: ReturnType<typeof vi.fn>, call = 0) {
  const [, init] = fetch.mock.calls[call] as unknown as [string, RequestInit];
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

describe('VoyageEmbeddingProvider', () => {
  it('sends the model, purpose and dimensions with the API key', async () => {
    const fetch = vi.fn(async () => okResponse([[1, 0, 0]]));
    const { provider } = providerWith(fetch);

    await provider.embed(['ramo de rosas'], 'query');

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://ai.example.com/v1/embeddings');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer test-key' });
    expect(sentBody(fetch)).toEqual({
      input: ['ramo de rosas'],
      model: 'voyage-4',
      input_type: 'query',
      output_dimension: DIMENSIONS,
    });
  });

  it('returns vectors in input order even when the API answers out of order', async () => {
    const fetch = vi.fn(async () =>
      okResponse([
        [1, 0, 0],
        [0, 1, 0],
      ]),
    );
    const { provider } = providerWith(fetch);

    const vectors = await provider.embed(['a', 'b'], 'document');

    expect(vectors).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ]);
  });

  it('splits more than 128 texts into several requests', async () => {
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      const { input } = JSON.parse(init.body as string) as { input: string[] };
      return okResponse(input.map(() => [1, 0, 0]));
    });
    const { provider } = providerWith(fetch);

    const vectors = await provider.embed(
      Array.from({ length: 130 }, (_, i) => `text ${i}`),
      'document',
    );

    expect(fetch).toHaveBeenCalledTimes(2);
    expect((sentBody(fetch, 0).input as string[]).length).toBe(128);
    expect((sentBody(fetch, 1).input as string[]).length).toBe(2);
    expect(vectors).toHaveLength(130);
  });

  it('retries a rate limit after the delay the API asks for', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('slow down', { status: 429, headers: { 'retry-after': '7' } }),
      )
      .mockResolvedValueOnce(okResponse([[1, 0, 0]]));
    const { provider, sleep } = providerWith(fetch);

    await provider.embed(['a'], 'document');

    expect(sleep).toHaveBeenCalledWith(7_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('gives up after four attempts and explains the free trial limit', async () => {
    const fetch = vi.fn(async () => new Response('slow down', { status: 429 }));
    const { provider } = providerWith(fetch);

    const error = await provider.embed(['a'], 'document').catch((e: unknown) => e);

    expect(fetch).toHaveBeenCalledTimes(4);
    expect(error).toBeInstanceOf(EmbeddingRequestError);
    expect((error as EmbeddingRequestError).status).toBe(429);
    expect((error as Error).message).toMatch(/free trial/);
  });

  it('does not retry a rejected key', async () => {
    const fetch = vi.fn(async () => new Response('bad key', { status: 401 }));
    const { provider } = providerWith(fetch);

    await expect(provider.embed(['a'], 'document')).rejects.toThrow(/VOYAGE_API_KEY/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects vectors with the wrong number of dimensions', async () => {
    const fetch = vi.fn(async () => okResponse([[1, 0]]));
    const { provider } = providerWith(fetch);

    await expect(provider.embed(['a'], 'document')).rejects.toThrow(/2 dimensions, expected 3/);
  });

  it('asks only once for a query, even when the API says when to retry', async () => {
    const fetch = vi.fn(
      async () => new Response('slow down', { status: 429, headers: { 'retry-after': '20' } }),
    );
    const { provider, sleep } = providerWith(fetch);

    await expect(provider.embed(['a'], 'query')).rejects.toThrow(/failed with 429/);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('stops waiting for a query that the API does not answer', async () => {
    const provider = new VoyageEmbeddingProvider({
      apiKey: 'test-key',
      baseUrl: 'https://ai.example.com/v1/',
      model: 'voyage-4',
      dimensions: DIMENSIONS,
      fetch: stalledFetch as unknown as typeof globalThis.fetch,
      retryPolicies: { ...RETRY_POLICIES, query: { ...RETRY_POLICIES.query, timeoutMs: 20 } },
    });

    const error = await provider.embed(['a'], 'query').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EmbeddingRequestError);
    expect((error as Error).message).toBe('Voyage did not answer within 20 ms');
  });

  it('puts no time limit on documents', async () => {
    const fetch = vi.fn(async () => okResponse([[1, 0, 0]]));
    const { provider } = providerWith(fetch);

    await provider.embed(['a'], 'document');

    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal).toBeUndefined();
  });
});
