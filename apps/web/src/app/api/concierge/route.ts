const API_URL = process.env.API_URL ?? 'http://localhost:4000';

/** Above the 60 s the API gives a turn. */
export const maxDuration = 75;

/**
 * Passes a concierge turn through to the API, so the browser stays on one
 * origin and never needs to know where the API is. The body is streamed back
 * as it arrives, and leaving the page cancels the turn in the API.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const upstream = await fetch(new URL('/api/v1/concierge/messages', API_URL), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'text/event-stream',
        ...shopperHeaders(request),
      },
      body: await request.text(),
      signal: request.signal,
    });

    const headers = new Headers({
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
      'cache-control': 'no-cache, no-transform',
    });
    const retryAfter = upstream.headers.get('retry-after');
    if (retryAfter) headers.set('retry-after', retryAfter);

    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return new Response(null, { status: 502 });
  }
}

/**
 * The API sees the address of this server, not the one of the shopper, so the
 * rate limit needs it forwarded. The API only believes it with the shared
 * secret, because anyone can call it and send the header.
 */
function shopperHeaders(request: Request): Record<string, string> {
  const secret = process.env.CONCIERGE_PROXY_SECRET;
  const ip = request.headers.get('x-real-ip');
  if (!secret || !ip) return {};
  return { 'x-shopper-ip': ip, 'x-concierge-proxy-secret': secret };
}
