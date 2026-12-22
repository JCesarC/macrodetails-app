export const PRODUCT_VECTOR_INDEX = 'product_vector';

export interface VectorIndexField {
  type: 'vector' | 'filter';
  path: string;
  numDimensions?: number;
  similarity?: 'cosine' | 'euclidean' | 'dotProduct';
}

/**
 * Atlas Vector Search index over `products.embedding`. Cosine similarity
 * compares direction only, which is what Voyage embeddings are trained for.
 * Filter fields let `$vectorSearch` pre-filter by the same criteria the
 * catalog already uses (active, category, occasion, price, vendor) before
 * ranking by meaning. Allergens are a filter too: embeddings do not
 * understand negation, so "sin gluten" must be an exact exclusion. Lead time
 * is one because a product that arrives late is not a worse match: it is
 * not an option.
 */
export function productVectorIndexDefinition(dimensions: number): { fields: VectorIndexField[] } {
  return {
    fields: [
      { type: 'vector', path: 'embedding', numDimensions: dimensions, similarity: 'cosine' },
      { type: 'filter', path: 'active' },
      { type: 'filter', path: 'category' },
      { type: 'filter', path: 'occasions' },
      { type: 'filter', path: 'price.amount' },
      { type: 'filter', path: 'vendorId' },
      { type: 'filter', path: 'allergens' },
      { type: 'filter', path: 'leadTimeHours' },
    ],
  };
}
