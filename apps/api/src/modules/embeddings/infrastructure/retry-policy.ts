import type { EmbeddingPurpose } from '../domain/embedding-provider.js';

/** How long and how often a failed embedding request may keep its caller waiting. */
export interface RetryPolicy {
  /** Total attempts, including the first one. */
  maxAttempts: number;
  /** Wait before the second attempt; it doubles on every later attempt. */
  baseDelayMs: number;
  /** Aborts an attempt that takes longer than this. Without it, there is no limit. */
  timeoutMs?: number;
}

/**
 * The same failure needs opposite reactions depending on who is waiting.
 * Documents are embedded by a background command that should finish the
 * batch, so it waits and retries. A query has a shopper waiting and a text
 * search to fall back to, so it gets one short attempt.
 */
export const RETRY_POLICIES: Record<EmbeddingPurpose, RetryPolicy> = {
  document: { maxAttempts: 4, baseDelayMs: 1_000 },
  query: { maxAttempts: 1, baseDelayMs: 0, timeoutMs: 2_000 },
};

export interface FailedAttempt {
  /** Attempts made so far, starting at 1. */
  attempt: number;
  /** HTTP status of the failed response. */
  status: number;
  /** Wait requested by the server, when it sent a valid `Retry-After` header. */
  retryAfterMs?: number;
}

/**
 * Decides what follows a failed attempt: the milliseconds to wait before
 * the next one, or undefined to give up. Only rate limits (429) and server
 * errors (5xx) can succeed later, so any other status gives up at once. The
 * wait requested by the server wins over the exponential backoff.
 */
export function nextRetryDelayMs(policy: RetryPolicy, failed: FailedAttempt): number | undefined {
  const retryable = failed.status === 429 || failed.status >= 500;
  if (!retryable || failed.attempt >= policy.maxAttempts) return undefined;
  return failed.retryAfterMs ?? policy.baseDelayMs * 2 ** (failed.attempt - 1);
}
