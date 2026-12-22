import type { Product } from '@macrodetails/contracts';

/** A valid catalog product: only the fields a test cares about need a value. */
export function product(slug: string, overrides: Partial<Product> = {}): Product {
  return {
    id: 'a'.repeat(24),
    slug,
    vendor: {
      id: 'b'.repeat(24),
      slug: 'taller-test',
      name: 'Taller Test',
      city: 'Campeche',
      logoUrl: null,
    },
    name: slug,
    description: '',
    category: 'desserts',
    occasions: [],
    tags: [],
    price: { amount: 50000, currency: 'MXN' },
    images: [],
    options: [],
    allergens: [],
    leadTimeHours: 4,
    ...overrides,
  };
}
