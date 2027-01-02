import { searchFilter } from './search-filter.js';

describe('searchFilter', () => {
  it('only keeps active products when there are no constraints', () => {
    expect(searchFilter({})).toEqual({ active: { $eq: true } });
  });

  it('matches category and occasion exactly', () => {
    expect(searchFilter({ category: 'desserts', occasion: 'mothers-day' })).toEqual({
      active: { $eq: true },
      category: { $eq: 'desserts' },
      occasions: { $eq: 'mothers-day' },
    });
  });

  it('bounds the price on either side', () => {
    expect(searchFilter({ maxPrice: 60000 })['price.amount']).toEqual({ $lte: 60000 });
    expect(searchFilter({ minPrice: 0, maxPrice: 60000 })['price.amount']).toEqual({
      $gte: 0,
      $lte: 60000,
    });
  });

  it('excludes every product that contains one of the allergens', () => {
    expect(searchFilter({ excludeAllergens: ['gluten', 'nuts'] }).allergens).toEqual({
      $nin: ['gluten', 'nuts', 'unconfirmed'],
    });
  });

  it('never offers unconfirmed allergens to someone with an allergy', () => {
    expect(searchFilter({ excludeAllergens: ['pollen'] }).allergens).toEqual({
      $nin: ['pollen', 'unconfirmed'],
    });
  });

  it('keeps only products ready in time, zero hours included', () => {
    expect(searchFilter({ maxLeadTimeHours: 28 }).leadTimeHours).toEqual({ $lte: 28 });
    expect(searchFilter({ maxLeadTimeHours: 0 }).leadTimeHours).toEqual({ $lte: 0 });
  });

  it('ignores an empty allergen list', () => {
    expect(searchFilter({ excludeAllergens: [] })).not.toHaveProperty('allergens');
  });
});
