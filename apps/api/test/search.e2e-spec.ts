import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Collection, Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { EmbedProductsUseCase, SearchProductsUseCase } from '../src/modules/catalog/index.js';
import { ProductRanking } from '../src/modules/catalog/domain/product-ranking.js';
import { EmbeddingProvider } from '../src/modules/embeddings/index.js';
import { createTestApp } from './support/create-test-app.js';
import { dropSearchIndexes, eventually, INDEX_READY_TIMEOUT_MS } from './support/search-indexes.js';

interface SearchBody {
  mode: string;
  items: { slug: string; category: string; price: { amount: number } }[];
}

describe('Product hybrid search (e2e)', () => {
  let app: INestApplication<App>;

  const search = async (query: Record<string, string>) =>
    (await request(app.getHttpServer()).get('/api/v1/products/search').query(query).expect(200))
      .body as SearchBody;

  beforeAll(async () => {
    app = await createTestApp();
    const connection = app.get<Connection>(getConnectionToken());
    const products = connection.collection('products') as unknown as Collection;
    await dropSearchIndexes(products);
    await connection.dropDatabase();
    await connection.syncIndexes();

    const { insertedId: vendorId } = await connection.collection('vendors').insertOne({
      slug: 'reposteria-test',
      name: 'Repostería Test',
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
      occasions: [],
      allergens: [],
      leadTimeHours: 4,
      active: true,
      createdAt: new Date(),
    };
    const price = (amount: number) => ({ amount, currency: 'MXN' });
    await products.insertMany([
      {
        ...base,
        slug: 'brownies-chocolate',
        name: 'Brownies de chocolate',
        category: 'desserts',
        tags: ['chocolate', 'postre'],
        allergens: ['gluten', 'eggs'],
        price: price(35000),
      },
      {
        ...base,
        slug: 'trufas-chocolate',
        name: 'Trufas de chocolate',
        category: 'chocolates',
        tags: ['chocolate', 'postre'],
        allergens: ['dairy'],
        price: price(45000),
      },
      {
        ...base,
        slug: 'pastel-chocolate',
        name: 'Pastel de chocolate',
        category: 'desserts',
        tags: ['chocolate', 'postre'],
        allergens: ['gluten', 'dairy', 'eggs'],
        price: price(80000),
        leadTimeHours: 48,
      },
      {
        ...base,
        slug: 'ramo-rosas',
        name: 'Ramo de rosas rojas',
        category: 'flowers',
        tags: ['rosas', 'romántico'],
        allergens: ['pollen'],
        price: price(60000),
      },
    ]);

    await app.get(EmbedProductsUseCase).execute();
    const ranking = app.get(ProductRanking, { strict: false });
    const [vector] = await app.get(EmbeddingProvider).embed(['chocolate'], 'query');
    await eventually(async () => {
      const found = await ranking.byMeaning(vector, {}, 4).catch(() => []);
      return found.length === 4 ? found : undefined;
    });
  }, INDEX_READY_TIMEOUT_MS + 30_000);

  afterAll(async () => {
    await app.close();
  });

  it('ranks by meaning and words together', async () => {
    const body = await search({ q: 'rosas rojas' });

    expect(body.mode).toBe('hybrid');
    expect(body.items[0].slug).toBe('ramo-rosas');
  });

  it('never returns a product with an excluded allergen', async () => {
    const body = await search({ q: 'postre de chocolate', excludeAllergens: 'gluten' });
    const slugs = body.items.map((item) => item.slug);

    expect(slugs[0]).toBe('trufas-chocolate');
    expect(slugs).not.toContain('brownies-chocolate');
    expect(slugs).not.toContain('pastel-chocolate');
  });

  it('applies category and price as exact filters', async () => {
    const body = await search({ q: 'chocolate', category: 'desserts', maxPrice: '50000' });

    expect(body.items.map((item) => item.slug)).toEqual(['brownies-chocolate']);
  });

  it('leaves out of both rankings what is not ready in time', async () => {
    const found = await app
      .get(SearchProductsUseCase)
      .findProducts({ q: 'chocolate', maxLeadTimeHours: 24, limit: 10 });

    expect(found.mode).toBe('hybrid');
    expect(found.products.map((product) => product.slug)).not.toContain('pastel-chocolate');
    expect(found.products.map((product) => product.slug)).toContain('brownies-chocolate');
  });

  it('rejects a search without a query', async () => {
    await request(app.getHttpServer()).get('/api/v1/products/search').expect(400);
  });

  it('keeps the product detail route working next to /search', async () => {
    await request(app.getHttpServer()).get('/api/v1/products/ramo-rosas').expect(200);
  });
});
