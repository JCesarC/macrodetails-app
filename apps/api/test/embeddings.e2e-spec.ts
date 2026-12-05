import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Collection, Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { EmbeddingProvider } from '../src/modules/embeddings/index.js';
import { EmbedProductsUseCase } from '../src/modules/catalog/index.js';
import { createTestApp } from './support/create-test-app.js';

const INDEX_READY_TIMEOUT_MS = 90_000;

describe('Product embeddings (e2e)', () => {
  let app: INestApplication<App>;
  let products: Collection;
  let embedProducts: EmbedProductsUseCase;

  beforeAll(async () => {
    app = await createTestApp();
    const connection = app.get<Connection>(getConnectionToken());
    await connection.dropDatabase();
    await connection.syncIndexes();
    products = connection.collection('products') as unknown as Collection;
    embedProducts = app.get(EmbedProductsUseCase);

    const { insertedId: vendorId } = await connection.collection('vendors').insertOne({
      slug: 'floreria-test',
      name: 'Florería Test',
      description: '',
      city: 'Campeche',
      logoUrl: null,
      leadTimeHours: 4,
      dailyCapacity: 10,
      active: true,
    });
    const base = {
      vendorId,
      description: '',
      tags: [],
      images: [],
      options: [],
      allergens: [],
      occasions: [],
      price: { amount: 50000, currency: 'MXN' },
      leadTimeHours: 4,
      active: true,
      createdAt: new Date(),
    };
    await products.insertMany([
      {
        ...base,
        slug: 'ramo-rosas',
        name: 'Ramo de rosas rojas',
        category: 'flowers',
        tags: ['rosas', 'romántico'],
      },
      {
        ...base,
        slug: 'pastel-chocolate',
        name: 'Pastel de chocolate',
        category: 'desserts',
        tags: ['chocolate'],
      },
      { ...base, slug: 'retirado', name: 'Producto retirado', category: 'flowers', active: false },
    ]);
  }, INDEX_READY_TIMEOUT_MS);

  afterAll(async () => {
    await app.close();
  });

  it('embeds active products and creates the vector index', async () => {
    const report = await embedProducts.execute();

    expect(report).toEqual({
      model: 'fake-hashing-v1',
      vectorIndex: 'created',
      total: 2,
      embedded: 2,
      skipped: 0,
    });
    const rose = await products.findOne({ slug: 'ramo-rosas' });
    expect(rose?.embedding).toHaveLength(1024);
    expect(rose?.embeddingMeta).toMatchObject({ model: 'fake-hashing-v1' });
    expect(await products.findOne({ slug: 'retirado' })).not.toHaveProperty('embedding');
  });

  it('skips unchanged products and re-embeds the ones whose text changed', async () => {
    expect(await embedProducts.execute()).toMatchObject({
      vectorIndex: 'unchanged',
      embedded: 0,
      skipped: 2,
    });

    await products.updateOne(
      { slug: 'pastel-chocolate' },
      { $set: { description: 'Bizcocho húmedo con ganache' } },
    );

    expect(await embedProducts.execute()).toMatchObject({ embedded: 1, skipped: 1 });
  });

  it(
    'finds products by meaning through the vector index',
    async () => {
      const [queryVector] = await app.get(EmbeddingProvider).embed(['rosas rojas'], 'query');
      await waitUntilQueryable(products, 'product_vector');

      const results = await products
        .aggregate<{ slug: string }>([
          {
            $vectorSearch: {
              index: 'product_vector',
              path: 'embedding',
              queryVector,
              numCandidates: 10,
              limit: 2,
              filter: { active: true },
            },
          },
          { $project: { slug: 1 } },
        ])
        .toArray();

      expect(results.map((r) => r.slug)[0]).toBe('ramo-rosas');
    },
    INDEX_READY_TIMEOUT_MS,
  );

  it('never returns embeddings from the catalog API', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/products').expect(200);
    const detail = await request(app.getHttpServer())
      .get('/api/v1/products/ramo-rosas')
      .expect(200);

    expect(JSON.stringify(res.body)).not.toMatch(/embedding/i);
    expect(JSON.stringify(detail.body)).not.toMatch(/embedding/i);
  });
});

async function waitUntilQueryable(collection: Collection, name: string): Promise<void> {
  const deadline = Date.now() + INDEX_READY_TIMEOUT_MS - 5_000;
  while (Date.now() < deadline) {
    const [index] = (await collection.listSearchIndexes(name).toArray()) as {
      queryable?: boolean;
    }[];
    if (index?.queryable) return;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`Search index "${name}" did not become queryable in time`);
}
