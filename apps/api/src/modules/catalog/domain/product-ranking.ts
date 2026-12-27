import type { Allergen, Category, Occasion } from '@macrodetails/contracts';
import type { ProductRecord } from './product-record.js';

/**
 * Hard constraints of a search. They are applied as exact filters before
 * any ranking, never left to similarity: a product that breaks one of them
 * must not appear, however close its meaning is.
 */
export interface SearchFilters {
  category?: Category;
  occasion?: Occasion;
  minPrice?: number;
  maxPrice?: number;
  excludeAllergens?: Allergen[];
  /** Longest preparation time that still arrives on the requested day. */
  maxLeadTimeHours?: number;
}

/**
 * Port: the two independent rankings hybrid search fuses. Both return
 * active products only, best match first, already filtered.
 */
export abstract class ProductRanking {
  /** Nearest products to a query embedding (Atlas `$vectorSearch`). */
  abstract byMeaning(
    queryVector: number[],
    filters: SearchFilters,
    limit: number,
  ): Promise<ProductRecord[]>;

  /** Products whose name, tags or description share words with the query. */
  abstract byText(text: string, filters: SearchFilters, limit: number): Promise<ProductRecord[]>;
}
