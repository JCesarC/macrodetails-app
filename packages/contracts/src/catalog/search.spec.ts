import { describe, expect, it } from 'vitest';
import { ProductSearchQuerySchema } from './search.js';

describe('ProductSearchQuerySchema', () => {
  it('requires a query and applies the default limit', () => {
    expect(ProductSearchQuerySchema.safeParse({}).success).toBe(false);
    expect(ProductSearchQuerySchema.parse({ q: ' algo dulce ' })).toEqual({
      q: 'algo dulce',
      limit: 10,
    });
  });

  it('reads excluded allergens from a comma-separated or repeated param', () => {
    expect(
      ProductSearchQuerySchema.parse({ q: 'pastel', excludeAllergens: 'gluten, nuts' }),
    ).toMatchObject({ excludeAllergens: ['gluten', 'nuts'] });
    expect(
      ProductSearchQuerySchema.parse({ q: 'pastel', excludeAllergens: ['gluten', 'dairy'] }),
    ).toMatchObject({ excludeAllergens: ['gluten', 'dairy'] });
  });

  it('rejects an unknown allergen', () => {
    expect(
      ProductSearchQuerySchema.safeParse({ q: 'pastel', excludeAllergens: 'gluten,cars' }).success,
    ).toBe(false);
  });

  it('caps the limit at 20 and checks the price range', () => {
    expect(ProductSearchQuerySchema.safeParse({ q: 'x', limit: '21' }).success).toBe(false);
    expect(
      ProductSearchQuerySchema.safeParse({ q: 'x', minPrice: '500', maxPrice: '100' }).success,
    ).toBe(false);
  });
});
