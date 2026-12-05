import type { EmbeddableProductContent } from './product-embedding.js';

export interface ProductEmbeddingCandidate extends EmbeddableProductContent {
  id: string;
  /** Fingerprint of the stored embedding, or null when the product has none yet. */
  embeddedFingerprint: string | null;
}

export interface ProductEmbedding {
  vector: number[];
  fingerprint: string;
  model: string;
}

export type VectorIndexChange = 'created' | 'updated' | 'unchanged';

/** Port: where product embeddings live and the index that searches them. */
export abstract class ProductEmbeddingStore {
  /** Active products only: inactive ones are never searched. */
  abstract listCandidates(): Promise<ProductEmbeddingCandidate[]>;
  abstract save(productId: string, embedding: ProductEmbedding): Promise<void>;
  /** Creates the vector search index, or updates it when its definition changed. */
  abstract ensureVectorIndex(dimensions: number): Promise<VectorIndexChange>;
}
