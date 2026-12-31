import { describe, expect, it } from 'vitest';
import { InMemoryUsageCounters } from '../../../../test/support/in-memory-usage-counters.js';
import { RateLimiter } from './rate-limiter.js';

const now = new Date('2026-12-27T18:00:30Z');
const later = (ms: number) => new Date(now.getTime() + ms);

describe('RateLimiter', () => {
  const limiter = () =>
    new RateLimiter(new InMemoryUsageCounters(), 'requests', { perMinute: 2, perDay: 3 });

  it('blocks a client over the limit of the minute until the next one', async () => {
    const limits = limiter();
    await limits.hit('a', now);
    await limits.hit('a', now);

    expect(await limits.hit('a', now)).toEqual({ allowed: false, retryAfterSeconds: 30 });
    expect(await limits.hit('b', now)).toEqual({ allowed: true });
    expect(await limits.hit('a', later(30_000))).toEqual({ allowed: true });
  });

  it('blocks a client over the limit of the day until midnight in Campeche', async () => {
    const limits = limiter();
    for (const minute of [0, 1, 2]) await limits.hit('a', later(minute * 60_000));

    expect(await limits.hit('a', later(180_000))).toEqual({
      allowed: false,
      retryAfterSeconds: 12 * 3600 - 210,
    });
  });

  it('keeps separate counts for each scope', async () => {
    const counters = new InMemoryUsageCounters();
    const limits = { perMinute: 1, perDay: 1 };
    await new RateLimiter(counters, 'requests', limits).hit('a', now);

    expect(await new RateLimiter(counters, 'search', limits).hit('a', now)).toEqual({
      allowed: true,
    });
  });

  it('never stores the address', async () => {
    const counters = new InMemoryUsageCounters();
    await new RateLimiter(counters, 'requests', { perMinute: 1, perDay: 1 }).hit(
      '203.0.113.7',
      now,
    );

    expect([...counters.totals.keys()].join()).not.toContain('203.0.113.7');
  });
});
