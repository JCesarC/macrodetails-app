import { describe, expect, it } from 'vitest';
import { product } from '../../../../test/support/product-fixture.js';
import { groundReply, type GiftLimits } from './ground-reply.js';

const brownies = product('brownies', {
  price: { amount: 35000, currency: 'MXN' },
  allergens: ['gluten', 'eggs'],
  leadTimeHours: 24,
});
const roses = product('rosas', { allergens: ['pollen'], leadTimeHours: 4 });
const seen = new Map([brownies, roses].map((item) => [item.slug, item]));

const noLimits: GiftLimits = { excludeAllergens: [] };
const recommend = (...slugs: string[]) => slugs.map((slug) => ({ slug, reason: `Por ${slug}` }));
const violationsOfBrownies = (limits: Partial<GiftLimits>) =>
  groundReply(recommend('brownies'), seen, { ...noLimits, ...limits }).rejected[0]?.violations;

describe('groundReply', () => {
  it('returns the catalog product next to the reason of the model', () => {
    expect(groundReply(recommend('rosas', 'brownies'), seen, noLimits)).toEqual({
      accepted: [
        { product: roses, reason: 'Por rosas' },
        { product: brownies, reason: 'Por brownies' },
      ],
      rejected: [],
    });
  });

  it('rejects a slug that no tool returned', () => {
    expect(groundReply(recommend('inventado', 'rosas'), seen, noLimits)).toEqual({
      accepted: [{ product: roses, reason: 'Por rosas' }],
      rejected: [{ slug: 'inventado', violations: ['unknown-product'] }],
    });
  });

  it('rejects a product over budget, but not one that costs exactly the budget', () => {
    expect(violationsOfBrownies({ maxPrice: 34999 })).toEqual(['over-budget']);
    expect(violationsOfBrownies({ maxPrice: 35000 })).toBeUndefined();
  });

  it('rejects unconfirmed allergens only when the shopper has an allergy', () => {
    const mystery = product('fresas', { allergens: ['unconfirmed'] });
    const review = (limits: GiftLimits) =>
      groundReply([{ slug: 'fresas', reason: 'r' }], new Map([['fresas', mystery]]), limits);

    expect(review({ excludeAllergens: ['nuts'] }).rejected).toEqual([
      { slug: 'fresas', violations: ['contains-allergen'] },
    ]);
    expect(review(noLimits).rejected).toEqual([]);
  });

  it('rejects a product with an excluded allergen', () => {
    expect(violationsOfBrownies({ excludeAllergens: ['nuts', 'gluten'] })).toEqual([
      'contains-allergen',
    ]);
    expect(violationsOfBrownies({ excludeAllergens: ['nuts'] })).toBeUndefined();
  });

  it('rejects a product that arrives late, but not one that is just in time', () => {
    expect(violationsOfBrownies({ maxLeadTimeHours: 23 })).toEqual(['too-late']);
    expect(violationsOfBrownies({ maxLeadTimeHours: 24 })).toBeUndefined();
  });

  it('applies a limit of zero hours', () => {
    expect(violationsOfBrownies({ maxLeadTimeHours: 0 })).toEqual(['too-late']);
  });

  it('reports every rule a product breaks', () => {
    expect(
      violationsOfBrownies({ maxPrice: 100, excludeAllergens: ['eggs'], maxLeadTimeHours: 1 }),
    ).toEqual(['over-budget', 'contains-allergen', 'too-late']);
  });

  it('keeps only the first of two recommendations for the same product', () => {
    const draft = [
      { slug: 'rosas', reason: 'Primera' },
      { slug: 'rosas', reason: 'Segunda' },
    ];

    expect(groundReply(draft, seen, noLimits).accepted).toEqual([
      { product: roses, reason: 'Primera' },
    ]);
  });
});
