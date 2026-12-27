import { productVectorIndexDefinition } from './product-vector-index.js';

describe('productVectorIndexDefinition', () => {
  it('indexes the embedding with the configured dimensions and cosine similarity', () => {
    const { fields } = productVectorIndexDefinition(1024);

    expect(fields).toContainEqual({
      type: 'vector',
      path: 'embedding',
      numDimensions: 1024,
      similarity: 'cosine',
    });
  });

  it('lets $vectorSearch filter by every hard constraint, allergens included', () => {
    const filterPaths = productVectorIndexDefinition(1024)
      .fields.filter((field) => field.type === 'filter')
      .map((field) => field.path);

    expect(filterPaths).toEqual(
      expect.arrayContaining([
        'active',
        'category',
        'occasions',
        'price.amount',
        'allergens',
        'leadTimeHours',
      ]),
    );
  });
});
