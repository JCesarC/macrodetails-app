/**
 * Damping constant from the original RRF paper (Cormack et al., 2009). It
 * keeps the first places of one list from drowning out an item that ranks
 * well in every list. Atlas `$rankFusion` uses the same default.
 */
export const RRF_K = 60;

/**
 * Reciprocal Rank Fusion: merges several rankings of the same items into
 * one. Each item scores `1 / (k + rank)` in every list where it appears
 * (rank starts at 1) and the scores add up, so an item found by more than
 * one search rises. Only positions count, never the raw scores, which is
 * what makes a cosine similarity and a text score comparable. Ties keep the
 * order in which items were first seen.
 */
export function reciprocalRankFusion<T>(
  rankings: readonly (readonly T[])[],
  keyOf: (item: T) => string,
  k = RRF_K,
): T[] {
  const fused = new Map<string, { item: T; score: number }>();

  for (const ranking of rankings) {
    ranking.forEach((item, index) => {
      const key = keyOf(item);
      const entry = fused.get(key) ?? { item, score: 0 };
      entry.score += 1 / (k + index + 1);
      fused.set(key, entry);
    });
  }

  return [...fused.values()].sort((a, b) => b.score - a.score).map((entry) => entry.item);
}
