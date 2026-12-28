const MAX_PER_VENDOR_FIRST = 2;

interface Candidate {
  slug: string;
  vendor: { id: string };
}

/**
 * Reorders search results so that the model reads a varied list first. It
 * only moves products, never removes them: gifts not shown before go ahead
 * of shown ones, and a vendor's third and later products go behind the
 * first two of every other vendor. Ranking order is kept inside each group,
 * so the best match stays first unless the shopper already saw it.
 * @param ranked Search results, best match first.
 * @param shown Slugs recommended earlier in the conversation.
 */
export function orderForVariety<T extends Candidate>(
  ranked: readonly T[],
  shown: ReadonlySet<string>,
): T[] {
  const perVendor = new Map<string, number>();
  const first: T[] = [];
  const crowded: T[] = [];
  const repeated: T[] = [];

  for (const product of ranked) {
    if (shown.has(product.slug)) {
      repeated.push(product);
      continue;
    }
    const count = (perVendor.get(product.vendor.id) ?? 0) + 1;
    perVendor.set(product.vendor.id, count);
    (count > MAX_PER_VENDOR_FIRST ? crowded : first).push(product);
  }

  return [...first, ...crowded, ...repeated];
}
