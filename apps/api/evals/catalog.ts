import { products } from '../src/seed/data/products.js';
import { SeedProductSchema } from '../src/seed/seed-schemas.js';
import type { CatalogItem } from './checks.js';

/** The demo catalog by slug: the ground truth the replies are checked against. */
export function seedCatalog(): Map<string, CatalogItem> {
  return new Map(
    products.map((raw) => {
      const product = SeedProductSchema.parse(raw);
      return [product.slug, product];
    }),
  );
}
