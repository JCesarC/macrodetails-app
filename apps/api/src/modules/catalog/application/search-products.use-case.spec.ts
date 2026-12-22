import { describe, expect, it } from 'vitest';
import type { Vendor } from '@macrodetails/contracts';
import {
  EmbeddingProvider,
  EmbeddingsNotConfiguredError,
  FakeEmbeddingProvider,
} from '../../embeddings/index.js';
import { VendorDirectory } from '../../vendors/index.js';
import { VendorRepository } from '../../vendors/domain/vendor.repository.js';
import { ProductRanking, type SearchFilters } from '../domain/product-ranking.js';
import type { ProductRecord } from '../domain/product-record.js';
import { SearchProductsUseCase } from './search-products.use-case.js';

const vendor: Vendor = {
  id: 'v'.padEnd(24, '0'),
  slug: 'floreria',
  name: 'Florería',
  description: '',
  city: 'Campeche',
  logoUrl: null,
  leadTimeHours: 4,
  dailyCapacity: 10,
  active: true,
};

class InMemoryVendors extends VendorRepository {
  findActive = async () => [vendor];
  findBySlug = async () => vendor;
  findByIds = async (ids: readonly string[]) => (ids.includes(vendor.id) ? [vendor] : []);
}

/** Returns canned rankings and remembers what it was asked. */
class ScriptedRanking extends ProductRanking {
  meaningCalls: { filters: SearchFilters; limit: number }[] = [];
  textCalls: { text: string; filters: SearchFilters; limit: number }[] = [];
  constructor(
    private readonly meaning: ProductRecord[],
    private readonly text: ProductRecord[],
  ) {
    super();
  }
  byMeaning = async (_vector: number[], filters: SearchFilters, limit: number) => {
    this.meaningCalls.push({ filters, limit });
    return this.meaning;
  };
  byText = async (text: string, filters: SearchFilters, limit: number) => {
    this.textCalls.push({ text, filters, limit });
    return this.text;
  };
}

class FailingEmbeddings extends EmbeddingProvider {
  readonly model = 'none';
  readonly dimensions = 0;
  embed = () => Promise.reject(new EmbeddingsNotConfiguredError());
}

function product(id: string, overrides: Partial<ProductRecord> = {}): ProductRecord {
  return {
    id: id.padEnd(24, '0'),
    slug: id,
    vendorId: vendor.id,
    name: id,
    description: '',
    category: 'flowers',
    occasions: [],
    tags: [],
    price: { amount: 50000, currency: 'MXN' },
    images: [],
    options: [],
    allergens: [],
    leadTimeHours: 4,
    createdAt: new Date(),
    ...overrides,
  };
}

function setup(
  meaning: ProductRecord[],
  text: ProductRecord[],
  embeddings: EmbeddingProvider = new FakeEmbeddingProvider(1024),
) {
  const ranking = new ScriptedRanking(meaning, text);
  const useCase = new SearchProductsUseCase(
    ranking,
    embeddings,
    new VendorDirectory(new InMemoryVendors()),
  );
  return { useCase, ranking };
}

const slugs = (result: { items: { slug: string }[] }) => result.items.map((item) => item.slug);

describe('SearchProductsUseCase', () => {
  it('fuses both rankings and puts first what both found', async () => {
    const { useCase } = setup(
      [product('rosas'), product('globos')],
      [product('tulipanes'), product('globos')],
    );

    const result = await useCase.execute({ q: 'algo bonito', limit: 10 });

    expect(result.mode).toBe('hybrid');
    expect(slugs(result)[0]).toBe('globos');
    expect(slugs(result)).toHaveLength(3);
  });

  it('passes the same exact filters to both rankings', async () => {
    const { useCase, ranking } = setup([], []);

    await useCase.execute({
      q: 'pastel',
      category: 'desserts',
      maxPrice: 60000,
      excludeAllergens: ['gluten'],
      limit: 5,
    });

    const expected = { category: 'desserts', maxPrice: 60000, excludeAllergens: ['gluten'] };
    expect(ranking.meaningCalls[0].filters).toMatchObject(expected);
    expect(ranking.textCalls[0].filters).toMatchObject(expected);
  });

  it('asks each ranking for more candidates than it returns', async () => {
    const many = Array.from({ length: 30 }, (_, i) => product(`p${i}`));
    const { useCase, ranking } = setup(many, []);

    const result = await useCase.execute({ q: 'regalo', limit: 5 });

    expect(ranking.meaningCalls[0].limit).toBe(10);
    expect(result.items).toHaveLength(5);
  });

  it('falls back to text when embeddings are unavailable', async () => {
    const { useCase, ranking } = setup(
      [product('rosas')],
      [product('tulipanes')],
      new FailingEmbeddings(),
    );

    const result = await useCase.execute({ q: 'tulipanes', limit: 10 });

    expect(result).toMatchObject({ mode: 'text' });
    expect(slugs(result)).toEqual(['tulipanes']);
    expect(ranking.meaningCalls).toHaveLength(0);
  });

  it('gives other modules the full product and a limit on lead time', async () => {
    const { useCase, ranking } = setup([product('rosas', { allergens: ['pollen'] })], []);

    const found = await useCase.findProducts({ q: 'rosas', maxLeadTimeHours: 28, limit: 8 });

    expect(found.products[0]).toMatchObject({
      slug: 'rosas',
      allergens: ['pollen'],
      vendor: { name: 'Florería' },
    });
    expect(ranking.meaningCalls[0].filters.maxLeadTimeHours).toBe(28);
    expect(ranking.textCalls[0].filters.maxLeadTimeHours).toBe(28);
  });

  it('hides products whose vendor is missing', async () => {
    const { useCase } = setup([product('huerfano', { vendorId: 'x'.padEnd(24, '0') })], []);

    expect((await useCase.execute({ q: 'algo', limit: 10 })).items).toEqual([]);
  });
});
