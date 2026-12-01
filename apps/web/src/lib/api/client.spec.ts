import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, apiGet } from './client';

const PingSchema = z.object({ ok: z.boolean() });

function respondWith(body: string, init: ResponseInit) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, init)));
}

describe('apiGet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses a JSON response with the given schema', async () => {
    respondWith('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });

    await expect(apiGet('/ping', PingSchema)).resolves.toEqual({ ok: true });
  });

  it('throws an ApiError with the status when the API answers with an error', async () => {
    respondWith('{"message":"Not found"}', {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });

    await expect(apiGet('/ping', PingSchema)).rejects.toMatchObject({ status: 404, path: '/ping' });
  });

  it('explains that API_URL is wrong when the response is not JSON', async () => {
    respondWith('<!DOCTYPE html><html></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });

    const error = await apiGet('/ping', PingSchema).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toMatch(/text\/html.*API_URL/);
  });
});
