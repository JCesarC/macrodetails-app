import { UNCONFIRMED_ALLERGENS } from '@macrodetails/contracts';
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
  const filter: SearchFilter = { active: { $eq: true } };

  if (filters.category) filter.category = { $eq: filters.category };
  if (filters.occasion) filter.occasions = { $eq: filters.occasion };
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    filter['price.amount'] = {
      ...(filters.minPrice !== undefined && { $gte: filters.minPrice }),
      ...(filters.maxPrice !== undefined && { $lte: filters.maxPrice }),
    };
  }
  if (filters.excludeAllergens?.length) {
    filter.allergens = { $nin: [...filters.excludeAllergens, UNCONFIRMED_ALLERGENS] };
  }
  if (filters.maxLeadTimeHours !== undefined) {
    filter.leadTimeHours = { $lte: filters.maxLeadTimeHours };
  }

  return filter;
}
