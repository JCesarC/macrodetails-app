import { z } from 'zod';
import { ProductSummarySchema } from './product.js';
import { ALLERGENS, AllergenSchema, CategorySchema, OccasionSchema } from './taxonomy.js';

/** Accepts `gluten,nuts` as well as a repeated `excludeAllergens` param. */
const commaSeparated = (value: unknown) =>
  typeof value === 'string'
    ? value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
    : value;

export const ProductSearchQuerySchema = z
  .object({
    /** What the shopper is looking for, in their own words. */
    q: z.string().trim().min(1).max(200),
    category: CategorySchema.optional(),
    occasion: OccasionSchema.optional(),
    /** Price bounds in centavos. */
    minPrice: z.coerce.number().int().nonnegative().optional(),
    maxPrice: z.coerce.number().int().nonnegative().optional(),
    /** Products that contain any of these, or have unconfirmed allergens, are never returned. */
    excludeAllergens: z
      .preprocess(commaSeparated, z.array(AllergenSchema).max(ALLERGENS.length))
      .optional(),
    limit: z.coerce.number().int().min(1).max(20).default(10),
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    message: 'minPrice must be less than or equal to maxPrice',
    path: ['minPrice'],
  });

/**
 * `hybrid` fused meaning and text; `text` means the embedding side was not
 * available (no key, Voyage down, index building) and only text matched.
 */
export const SearchModeSchema = z.enum(['hybrid', 'text']);

export const ProductSearchResultSchema = z
  .object({
    items: z.array(ProductSummarySchema),
    mode: SearchModeSchema,
  })
  .meta({ id: 'ProductSearchResult' });

export type ProductSearchQuery = z.infer<typeof ProductSearchQuerySchema>;
export type SearchMode = z.infer<typeof SearchModeSchema>;
export type ProductSearchResult = z.infer<typeof ProductSearchResultSchema>;
