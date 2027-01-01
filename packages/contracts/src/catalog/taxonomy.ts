import { z } from 'zod';

/**
 * Taxonomies are closed sets of keys. Human-readable labels live in the
 * web app's i18n dictionaries, never here.
 */
export const CATEGORIES = [
  'flowers',
  'desserts',
  'chocolates',
  'gift-boxes',
  'balloons',
  'personalized',
] as const;

export const OCCASIONS = [
  'birthday',
  'anniversary',
  'valentines',
  'mothers-day',
  'graduation',
  'congratulations',
  'thank-you',
  'get-well',
  'just-because',
] as const;

export const ALLERGENS = ['gluten', 'dairy', 'eggs', 'nuts', 'peanuts', 'soy', 'pollen'] as const;

/** What a product carries when its vendor has not declared its allergens. */
export const UNCONFIRMED_ALLERGENS = 'unconfirmed';

export const PRODUCT_ALLERGENS = [...ALLERGENS, UNCONFIRMED_ALLERGENS] as const;

export const CategorySchema = z.enum(CATEGORIES);
export const OccasionSchema = z.enum(OCCASIONS);
export const AllergenSchema = z.enum(ALLERGENS);
export const ProductAllergenSchema = z.enum(PRODUCT_ALLERGENS);

export type Category = z.infer<typeof CategorySchema>;
export type Occasion = z.infer<typeof OccasionSchema>;
export type Allergen = z.infer<typeof AllergenSchema>;
export type ProductAllergen = z.infer<typeof ProductAllergenSchema>;

/**
 * Whether a product is unsafe for someone who cannot have `excluded`. Unconfirmed
 * allergens count as unsafe for any allergy: the absence of data is not a promise.
 */
export function mayContainAllergen(
  allergens: readonly ProductAllergen[],
  excluded: readonly Allergen[],
): boolean {
  if (excluded.length === 0) return false;
  return allergens.some(
    (allergen) => allergen === UNCONFIRMED_ALLERGENS || excluded.includes(allergen),
  );
}
