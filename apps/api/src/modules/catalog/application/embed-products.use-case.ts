import { Injectable } from '@nestjs/common';
import { EmbeddingProvider } from '../../embeddings/index.js';
import { embeddingFingerprint, productEmbeddingText } from '../domain/product-embedding.js';
import {
  ProductEmbeddingStore,
  type VectorIndexChange,
} from '../domain/product-embedding.store.js';

/**
 * Products per embedding request. Small enough to stay under the Voyage
 * free-trial limit of 10K tokens per minute, and every batch is saved
 * before the next one starts, so a failed run resumes where it stopped.
 */
const BATCH_SIZE = 32;

export interface EmbedProductsReport {
  model: string;
  vectorIndex: VectorIndexChange;
  total: number;
  embedded: number;
  skipped: number;
}

/**
 * Makes sure every active product has an up-to-date embedding and that the
 * vector search index exists. Idempotent: products whose text, model and
 * vector size did not change since the last run are skipped.
 */
@Injectable()
export class EmbedProductsUseCase {
  constructor(
    private readonly store: ProductEmbeddingStore,
    private readonly embeddings: EmbeddingProvider,
  ) {}

  async execute(): Promise<EmbedProductsReport> {
    const { model, dimensions } = this.embeddings;
    const vectorIndex = await this.store.ensureVectorIndex(dimensions);
    const candidates = await this.store.listCandidates();

    const pending = candidates
      .map((product) => {
        const text = productEmbeddingText(product);
        return { product, text, fingerprint: embeddingFingerprint(text, model, dimensions) };
      })
      .filter(({ product, fingerprint }) => product.embeddedFingerprint !== fingerprint);

    for (let start = 0; start < pending.length; start += BATCH_SIZE) {
      const batch = pending.slice(start, start + BATCH_SIZE);
      const vectors = await this.embeddings.embed(
        batch.map(({ text }) => text),
        'document',
      );
      for (const [i, { product, fingerprint }] of batch.entries()) {
        await this.store.save(product.id, { vector: vectors[i]!, fingerprint, model });
      }
    }

    return {
      model,
      vectorIndex,
      total: candidates.length,
      embedded: pending.length,
      skipped: candidates.length - pending.length,
    };
  }
}
