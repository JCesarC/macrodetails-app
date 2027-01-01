import { describe, expect, it } from 'vitest';
import { catalogs, selectCatalog } from './catalogs.js';
import { SeedProductSchema, SeedVendorSchema } from './seed-schemas.js';

describe('real catalog', () => {
  const { vendors, products } = catalogs.real;

  it('matches the public contracts', () => {
    expect(() => vendors.map((v) => SeedVendorSchema.parse(v))).not.toThrow();
    expect(() => products.map((p) => SeedProductSchema.parse(p))).not.toThrow();
  });

  it('only references its own vendors and never repeats a slug', () => {
    const slugs = vendors.map((v) => v.slug);

    expect(products.every((p) => slugs.includes(p.vendorSlug))).toBe(true);
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
  });

  it('never claims a product is free of allergens', () => {
    expect(products.every((p) => p.allergens.includes('unconfirmed'))).toBe(true);
  });

  it('asks for two days of notice', () => {
    expect(products.every((p) => p.leadTimeHours === 48)).toBe(true);
  });
});

describe('selectCatalog', () => {
  it('rejects a name it does not know', () => {
    expect(() => selectCatalog('rael')).toThrow('Unknown catalog');
  });
});
