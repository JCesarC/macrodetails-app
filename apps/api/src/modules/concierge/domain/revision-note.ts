import { SlugSchema } from '@macrodetails/contracts';
import type { GroundingResult, Violation } from './ground-reply.js';
import type { PairOverBudget } from './pairs-over-budget.js';

const EXPLANATIONS: Record<Violation, string> = {
  'unknown-product': 'no tool returned this slug in this turn',
  'over-budget': 'costs more than the budget',
  'contains-allergen': 'contains an allergen the shopper excluded',
  'too-late': 'cannot arrive on the requested day',
};

/** Tells the model what is wrong with its reply and how to fix it. */
export function revisionNote(
  rejected: GroundingResult['rejected'],
  overBudget: readonly PairOverBudget[],
): string {
  const lines = ['Automatic catalog check, not written by the shopper.'];

  if (rejected.length > 0) {
    lines.push(
      'These recommendations cannot be shown:',
      ...rejected.map(
        ({ slug, violations }) =>
          `- ${nameOf(slug)}: ${violations.map((violation) => EXPLANATIONS[violation]).join('; ')}`,
      ),
      'Replace these products with others that the tools return and that respect every limit, or ' +
        'leave them out.',
    );
  }
  if (overBudget.length > 0) {
    lines.push(
      'Each of these gifts is within the budget, but together they cost more than it:',
      ...overBudget.map(([earlier, added]) => `- ${earlier.slug} + ${added.slug}`),
      'Keep recommending them, and say in the message that together they exceed the budget, ' +
        'without writing amounts.',
    );
  }

  lines.push('Answer the last message of the shopper again. Do not mention this check.');
  return lines.join('\n');
}

/** A malformed slug is free text, which must not pass for a part of the check. */
function nameOf(slug: string): string {
  return SlugSchema.safeParse(slug).success ? slug : 'a slug with an invalid format';
}
