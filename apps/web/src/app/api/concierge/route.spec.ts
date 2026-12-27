import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const request = () =>
  new Request('http://web.test/api/concierge', {
    method: 'POST',
    headers: { 'x-real-ip': '203.0.113.7' },
    body: '{"messages":[]}',
  });

const upstream = (response: Response) => {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

describe('POST /api/concierge', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('passes the body to the API and its status back', async () => {
    const fetch = upstream(new Response(null, { status: 429, headers: { 'retry-after': '30' } }));

    const response = await POST(request());

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('30');
    expect(fetch.mock.calls[0]?.[1].body).toBe('{"messages":[]}');
  });

  it('forwards the shopper IP only together with the shared secret', async () => {
    const fetch = upstream(new Response(''));

    await POST(request());
    vi.stubEnv('CONCIERGE_PROXY_SECRET', 's3cret');
    await POST(request());

    expect(fetch.mock.calls[0]?.[1].headers).not.toHaveProperty('x-shopper-ip');
    expect(fetch.mock.calls[1]?.[1].headers).toMatchObject({
      'x-shopper-ip': '203.0.113.7',
      'x-concierge-proxy-secret': 's3cret',
    });
  });

  it('answers 502 when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')));

    expect((await POST(request())).status).toBe(502);
  });
});
