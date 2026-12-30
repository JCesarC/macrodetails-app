import { ConciergeReplySchema } from '@macrodetails/contracts';
import { z } from 'zod';
import type { Turn } from './conversation';

export const SESSION_KEY = 'macrodetails.concierge';
export const SESSION_TTL_MS = 60 * 60 * 1000;

const ErrorCodeSchema = z.enum([
  'off',
  'rate-limited',
  'daily-limit',
  'unavailable',
  'timeout',
  'refused',
  'incomplete',
  'stopped',
]);

const SessionSchema = z.object({
  savedAt: z.number(),
  turns: z.array(
    z.object({
      id: z.number().int(),
      question: z.string(),
      outcome: z
        .discriminatedUnion('kind', [
          z.object({ kind: z.literal('reply'), reply: ConciergeReplySchema }),
          z.object({ kind: z.literal('error'), code: ErrorCodeSchema }),
        ])
        .nullable(),
    }),
  ),
});

type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function saveConversation(
  store: SessionStore,
  turns: readonly Turn[],
  now = Date.now(),
): void {
  try {
    store.setItem(SESSION_KEY, JSON.stringify({ savedAt: now, turns }));
  } catch {
    clearConversation(store);
  }
}

/**
 * The conversation kept for this tab, or an empty one when it expired or no
 * longer matches the contracts. An answer that was still on its way when the
 * page closed comes back as stopped, so the shopper can ask for it again.
 */
export function loadConversation(store: SessionStore, now = Date.now()): Turn[] {
  try {
    const stored = store.getItem(SESSION_KEY);
    if (!stored) return [];

    const session = SessionSchema.safeParse(JSON.parse(stored));
    if (!session.success || now - session.data.savedAt >= SESSION_TTL_MS) {
      clearConversation(store);
      return [];
    }
    return session.data.turns.map((turn) => ({
      ...turn,
      outcome: turn.outcome ?? { kind: 'error', code: 'stopped' },
    }));
  } catch {
    clearConversation(store);
    return [];
  }
}

export function clearConversation(store: SessionStore): void {
  try {
    store.removeItem(SESSION_KEY);
  } catch {
    return;
  }
}
