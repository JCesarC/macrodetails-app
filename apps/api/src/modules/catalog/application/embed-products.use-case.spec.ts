import { describe, expect, it, vi } from 'vitest';
import { EmbeddingProvider, FakeEmbeddingProvider } from '../../embeddings/index.js';
import {
  ProductEmbeddingStore,
  type ProductEmbedding,
  type ProductEmbeddingCandidate,
} from '../domain/product-embedding.store.js';
import { EmbedProductsUseCase } from './embed-products.use-case.js';

class InMemoryEmbeddingStore extends ProductEmbeddingStore {
  readonly saved = new Map<string, ProductEmbedding>();
  indexDimensions?: number;

  constructor(readonly candidates: ProductEmbeddingCandidate[]) {
    super();
  }

  listCandidates = async () =>
    this.candidates.map((candidate) => ({
      ...candidate,
      embeddedFingerprint: this.saved.get(candidate.id)?.fingerprint ?? null,
    }));

  save = async (id: string, embedding: ProductEmbedding) => {
    this.saved.set(id, embedding);
  };

  ensureVectorIndex = async (dimensions: number) => {
    const change = this.indexDimensions === undefined ? 'created' : 'unchanged';
    this.indexDimensions = dimensions;
    return change;
  };
}

function product(id: string, name: string): ProductEmbeddingCandidate {
  return {
    id,
    name,
    description: '',
    category: 'flowers',
    occasions: [],
    tags: [],
    allergens: [],
    embeddedFingerprint: null,
  };
}

function setup(count: number, provider: EmbeddingProvider = new FakeEmbeddingProvider(8)) {
  const store = new InMemoryEmbeddingStore(
    Array.from({ length: count }, (_, i) => product(String(i), `Producto ${i}`)),
  );
  return { store, provider, useCase: new EmbedProductsUseCase(store, provider) };
}

describe('EmbedProductsUseCase', () => {
  it('embeds every product and creates the index with the provider dimensions', async () => {
    const { store, useCase } = setup(3);

    const report = await useCase.execute();

    expect(report).toEqual({
      model: 'fake-hashing-v1',
      vectorIndex: 'created',
      total: 3,
      embedded: 3,
      skipped: 0,
    });
    expect(store.indexDimensions).toBe(8);
    expect(store.saved.get('0')).toMatchObject({ model: 'fake-hashing-v1' });
    expect(store.saved.get('0')!.vector).toHaveLength(8);
  });

  it('skips products whose text did not change since the last run', async () => {
    const { store, useCase } = setup(3);
    await useCase.execute();
    store.candidates[1]!.description = 'Ahora con descripción';

    const report = await useCase.execute();

    expect(report).toMatchObject({ vectorIndex: 'unchanged', embedded: 1, skipped: 2 });
  });

  it('asks for document embeddings in batches of 32', async () => {
    const { provider, useCase } = setup(70);
    const embed = vi.spyOn(provider, 'embed');

    await useCase.execute();

    expect(embed.mock.calls.map(([texts]) => texts.length)).toEqual([32, 32, 6]);
    expect(embed.mock.calls.every(([, purpose]) => purpose === 'document')).toBe(true);
  });

  it('keeps the batches already saved when a later one fails', async () => {
    const { store, provider, useCase } = setup(40);
    vi.spyOn(provider, 'embed')
      .mockImplementationOnce((texts) => new FakeEmbeddingProvider(8).embed(texts))
      .mockRejectedValueOnce(new Error('rate limited'));

    await expect(useCase.execute()).rejects.toThrow('rate limited');
    expect(store.saved.size).toBe(32);
  });
});
