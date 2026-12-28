import type {
  ConciergeActivity,
  ConciergeErrorCode,
  ConciergeMessage,
  ConciergeReply,
} from '@macrodetails/contracts';
import { readConciergeEvents } from './sse';

export const CONCIERGE_PATH = '/api/concierge';

/** `off` the endpoint is turned off; `rate-limited` too many messages; `stopped` the shopper left. */
export type ConciergeFailure = ConciergeErrorCode | 'off' | 'rate-limited' | 'stopped';

export type ConciergeOutcome =
  { kind: 'reply'; reply: ConciergeReply } | { kind: 'error'; code: ConciergeFailure };

interface AskOptions {
  signal: AbortSignal;
  onActivity: (activity: ConciergeActivity) => void;
}

/** Runs one turn. It always resolves: every way of failing is an outcome to show. */
export async function askConcierge(
  messages: ConciergeMessage[],
  { signal, onActivity }: AskOptions,
): Promise<ConciergeOutcome> {
  try {
    const response = await fetch(CONCIERGE_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages }),
      signal,
    });
    if (!response.ok || !response.body) return failure(codeForStatus(response.status));

    for await (const event of readConciergeEvents(response.body)) {
      if (event.type === 'step') onActivity(event.data.activity);
      else if (event.type === 'reply') return { kind: 'reply', reply: event.data };
      else return failure(event.data.code);
    }
    return failure('unavailable');
  } catch {
    return failure(signal.aborted ? 'stopped' : 'unavailable');
  }
}

function failure(code: ConciergeFailure): ConciergeOutcome {
  return { kind: 'error', code };
}

function codeForStatus(status: number): ConciergeFailure {
  if (status === 503) return 'off';
  if (status === 429) return 'rate-limited';
  return 'unavailable';
}
