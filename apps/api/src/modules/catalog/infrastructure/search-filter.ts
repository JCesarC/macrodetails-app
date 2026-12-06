import type { SearchFilters } from '../domain/product-ranking.js';

export type SearchFilter = Record<string, unknown>;

/**
 * Translates the search constraints into one MongoDB filter that both
 * rankings share. It only uses operators that `$vectorSearch` pre-filters
 * accept ($eq, $nin, $gte, $lte), so the same object works in a `find`
 * next to `$text` and inside `$vectorSearch.filter`. Every path it uses
 * must be a filter field of the vector index.
 */
export function searchFilter(filters: SearchFilters): SearchFilter {
  throw new Error('AI-02 exercise 3: implement searchFilter (see the Notion guide)');
}
