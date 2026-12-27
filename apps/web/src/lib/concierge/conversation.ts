import {
  CONCIERGE_MAX_MESSAGES,
  CONCIERGE_MAX_MESSAGE_LENGTH,
  type ConciergeMessage,
  type ConciergeReply,
} from '@macrodetails/contracts';
import type { ConciergeOutcome } from './ask';

export interface Turn {
  id: number;
  question: string;
  /** Null while the answer is on its way. */
  outcome: ConciergeOutcome | null;
}

/** Each past turn is a question and an answer, and the new question needs one more place. */
const MAX_PAST_TURNS = Math.floor((CONCIERGE_MAX_MESSAGES - 1) / 2);

/**
 * The conversation to send with a new question, since the API keeps none.
 * Turns without a reply are left out, and the oldest go first once the
 * limit is reached.
 */
export function toRequestMessages(turns: readonly Turn[], question: string): ConciergeMessage[] {
  const past = turns
    .flatMap(({ question, outcome }) =>
      outcome?.kind === 'reply' ? [{ question, reply: outcome.reply }] : [],
    )
    .slice(-MAX_PAST_TURNS)
    .flatMap(({ question, reply }): ConciergeMessage[] => [
      { role: 'user', content: question },
      { role: 'assistant', content: toHistoryText(reply) },
    ]);

  return [...past, { role: 'user', content: question }];
}

/** Names the products shown, so "the second one" means something on the next turn. */
function toHistoryText({ message, recommendations, followUpQuestion }: ConciergeReply): string {
  const shown = recommendations.map(
    ({ product }, index) => `${index + 1}. ${product.name} (${product.slug})`,
  );
  return [message, ...shown, followUpQuestion]
    .filter(Boolean)
    .join('\n')
    .slice(0, CONCIERGE_MAX_MESSAGE_LENGTH);
}
