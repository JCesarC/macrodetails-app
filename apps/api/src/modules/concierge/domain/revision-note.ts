import { SlugSchema } from '@macrodetails/contracts';
import type { GroundingResult, Violation } from './ground-reply.js';

const EXPLANATIONS: Record<Violation, string> = {
  'unknown-product': 'no tool returned this slug in this turn',
  'over-budget': 'costs more than the budget',
  'contains-allergen': 'contains an allergen the shopper excluded',
  'too-late': 'cannot arrive on the requested day',
};

/** Tells the model which recommendations cannot be shown and how to fix its reply. */
export function revisionNote(rejected: GroundingResult['rejected']): string {
  const problems = rejected.map(
    ({ slug, violations }) =>
      `- ${nameOf(slug)}: ${violations.map((violation) => EXPLANATIONS[violation]).join('; ')}`,
  );
  return [
    'Automatic catalog check, not written by the shopper. These recommendations cannot be shown:',
    ...problems,
    'Answer the last message of the shopper again. Replace these products with others that the ' +
      'tools return and that respect every limit, or leave them out. Do not mention this check.',
  ].join('\n');
}

/** A malformed slug is free text, which must not pass for a part of the check. */
function nameOf(slug: string): string {
  return SlugSchema.safeParse(slug).success ? slug : 'a slug with an invalid format';
}
