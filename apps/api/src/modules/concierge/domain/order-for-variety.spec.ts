import { describe, expect, it } from 'vitest';
import { orderForVariety } from './order-for-variety.js';

const gift = (slug: string, vendorId: string) => ({ slug, vendor: { id: vendorId } });
const slugs = (products: { slug: string }[]) => products.map(({ slug }) => slug);

const ranked = [
  gift('taza', 'taller'),
  gift('llavero', 'taller'),
  gift('vela', 'taller'),
  gift('ramo', 'floreria'),
  gift('brownies', 'dulceria'),
];

describe('orderForVariety', () => {
  it('puts the third product of a vendor behind the other vendors', () => {
    expect(slugs(orderForVariety(ranked, new Set()))).toEqual([
      'taza',
      'llavero',
      'ramo',
      'brownies',
      'vela',
    ]);
  });

  it('puts already shown gifts last without dropping them', () => {
    expect(slugs(orderForVariety(ranked, new Set(['taza', 'ramo'])))).toEqual([
      'llavero',
      'vela',
      'brownies',
      'taza',
      'ramo',
    ]);
  });

  it('keeps the ranking when one vendor is all there is', () => {
    const flowers = [gift('a', 'floreria'), gift('b', 'floreria'), gift('c', 'floreria')];

    expect(slugs(orderForVariety(flowers, new Set()))).toEqual(['a', 'b', 'c']);
  });
});
