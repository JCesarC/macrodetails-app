import { Injectable, Logger } from '@nestjs/common';
import type {
  Product,
  ProductSearchQuery,
  ProductSearchResult,
  SearchMode,
} from '@macrodetails/contracts';
import { EmbeddingProvider } from '../../embeddings/index.js';
import { VendorDirectory } from '../../vendors/index.js';
import { ProductRanking, type SearchFilters } from '../domain/product-ranking.js';
import type { ProductRecord } from '../domain/product-record.js';
import { reciprocalRankFusion } from '../domain/rank-fusion.js';
import { toProduct, toProductSummary } from './product-mapper.js';

/**
 * Each ranking returns more items than requested so that fusion has room to
 * promote a product that is only second-best in both lists.
 */
const CANDIDATES_PER_RESULT = 2;

/** What the public search accepts, plus the limits only other modules can set. */
export interface ProductSearchCriteria extends ProductSearchQuery {
  maxLeadTimeHours?: number;
}

export interface FoundProducts {
  products: Product[];
  mode: SearchMode;
}

/**
 * Hybrid search: ranks products by meaning (embeddings) and by words
 * (text index) under the same exact filters, then fuses both rankings with
 * RRF. Meaning finds "para alguien enfermo" → get-well gifts; words find
 * exact names and tags. If the meaning side fails, the search degrades to
 * text only instead of failing.
 */
@Injectable()
export class SearchProductsUseCase {
  private readonly logger = new Logger(SearchProductsUseCase.name);

  constructor(
    private readonly ranking: ProductRanking,
    private readonly embeddings: EmbeddingProvider,
    private readonly vendors: VendorDirectory,
  ) {}

  async execute(query: ProductSearchQuery): Promise<ProductSearchResult> {
    const { products, mode } = await this.findProducts(query);
    return { items: products.map((product) => toProductSummary(product, product.vendor)), mode };
  }

  /** Same search with every product detail, allergens and description included. */
  async findProducts(query: ProductSearchCriteria): Promise<FoundProducts> {
    const filters: SearchFilters = {
      category: query.category,
      occasion: query.occasion,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      excludeAllergens: query.excludeAllergens,
      maxLeadTimeHours: query.maxLeadTimeHours,
    };
    const candidates = query.limit * CANDIDATES_PER_RESULT;

    const [byMeaning, byText] = await Promise.all([
      this.rankByMeaning(query.q, filters, candidates),
      this.ranking.byText(query.q, filters, candidates),
    ]);

    const fused = reciprocalRankFusion(
      byMeaning ? [byMeaning, byText] : [byText],
      (product) => product.id,
    ).slice(0, query.limit);

    return { products: await this.withVendors(fused), mode: byMeaning ? 'hybrid' : 'text' };
  }

  /** Returns undefined when the meaning side is unavailable. */
  private async rankByMeaning(
    text: string,
    filters: SearchFilters,
    limit: number,
  ): Promise<ProductRecord[] | undefined> {
    try {
      const [queryVector] = await this.embeddings.embed([text], 'query');
      return await this.ranking.byMeaning(queryVector, filters, limit);
    } catch (error) {
      this.logger.warn(`Searching by text only: ${(error as Error).message}`);
      return undefined;
    }
  }

  private async withVendors(products: ProductRecord[]): Promise<Product[]> {
    const vendorsById = await this.vendors.summariesByIds(products.map((p) => p.vendorId));
    return products.flatMap((product) => {
      const vendor = vendorsById.get(product.vendorId);
      return vendor ? [toProduct(product, vendor)] : [];
    });
  }
}
