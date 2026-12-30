import { createHash } from 'node:crypto';
import { campecheDay, secondsUntilNextCampecheDay } from '../../../shared/campeche-day.js';
import type { UsageCounters } from '../domain/usage-counters.js';

const MINUTE_MS = 60_000;
const DAY_COUNTER_TTL_MS = 48 * 60 * MINUTE_MS;

export interface RateLimits {
  perMinute: number;
  perDay: number;
}

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Fixed windows per client. A request over the limit of the minute does not
 * count towards the day. Addresses are stored hashed. Limiters with different
 * scopes keep separate counts.
 */
export class RateLimiter {
  constructor(
    private readonly counters: UsageCounters,
    private readonly scope: string,
    private readonly limits: RateLimits,
  ) {}

  async hit(address: string, now = new Date()): Promise<RateLimitResult> {
    const client = createHash('sha256').update(address).digest('hex').slice(0, 32);
    const key = `${this.scope}:${client}`;
    const minute = Math.floor(now.getTime() / MINUTE_MS);
    const nextMinute = (minute + 1) * MINUTE_MS;

    const inMinute = await this.counters.add(
      `${key}:minute:${minute}`,
      1,
      new Date(nextMinute + MINUTE_MS),
    );
    if (inMinute > this.limits.perMinute) {
      return { allowed: false, retryAfterSeconds: Math.ceil((nextMinute - now.getTime()) / 1000) };
    }

    const inDay = await this.counters.add(
      `${key}:day:${campecheDay(now)}`,
      1,
      new Date(now.getTime() + DAY_COUNTER_TTL_MS),
    );
    if (inDay > this.limits.perDay) {
      return { allowed: false, retryAfterSeconds: secondsUntilNextCampecheDay(now) };
    }
    return { allowed: true };
  }
}
