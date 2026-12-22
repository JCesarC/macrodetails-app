import { describe, expect, it } from 'vitest';
import { nextRetryDelayMs, RETRY_POLICIES, type RetryPolicy } from './retry-policy.js';

const policy: RetryPolicy = { maxAttempts: 4, baseDelayMs: 1_000 };

describe('nextRetryDelayMs', () => {
  it.each([
    [1, 1_000],
    [2, 2_000],
    [3, 4_000],
  ])('doubles the wait after attempt %i', (attempt, expected) => {
    expect(nextRetryDelayMs(policy, { attempt, status: 429 })).toBe(expected);
  });

  it.each([500, 502, 503])('retries a %i server error', (status) => {
    expect(nextRetryDelayMs(policy, { attempt: 1, status })).toBe(1_000);
  });

  it.each([400, 401, 403, 404])('gives up at once on a %i', (status) => {
    expect(nextRetryDelayMs(policy, { attempt: 1, status })).toBeUndefined();
  });

  it('gives up when the attempts run out', () => {
    expect(nextRetryDelayMs(policy, { attempt: 4, status: 429 })).toBeUndefined();
  });

  it('prefers the wait requested by the server over the backoff', () => {
    const failed = { attempt: 2, status: 429, retryAfterMs: 7_000 };

    expect(nextRetryDelayMs(policy, failed)).toBe(7_000);
  });

  it('does not let the server extend the number of attempts', () => {
    const failed = { attempt: 4, status: 429, retryAfterMs: 7_000 };

    expect(nextRetryDelayMs(policy, failed)).toBeUndefined();
  });

  it('never retries a query, whatever the server asks for', () => {
    const failed = { attempt: 1, status: 429, retryAfterMs: 20_000 };

    expect(nextRetryDelayMs(RETRY_POLICIES.query, failed)).toBeUndefined();
  });
});
