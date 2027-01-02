import type { Product } from '@macrodetails/contracts';

/** An earlier gift and an added one that cost more than the budget together. */
export type PairOverBudget = readonly [earlier: Product, added: Product];

/**
 * The budget limits each gift, so these pairs can be recommended, but the
 * shopper who wants both has to know.
 * @param gifts Gifts of this reply.
 * @param shown Slugs of the gifts shown earlier in the conversation.
 * @param maxPrice Budget in centavos. A pair at exactly this price is within budget.
 */
export function pairsOverBudget(
  gifts: readonly Product[],
  shown: ReadonlySet<string>,
  maxPrice: number,
): PairOverBudget[] {
  const added = gifts.filter(({ slug }) => !shown.has(slug));
  return gifts
    .filter(({ slug }) => shown.has(slug))
    .flatMap((earlier) =>
      added
        .filter(({ price }) => earlier.price.amount + price.amount > maxPrice)
        .map((gift): PairOverBudget => [earlier, gift]),
    );
}
