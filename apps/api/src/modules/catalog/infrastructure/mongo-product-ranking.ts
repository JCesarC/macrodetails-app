import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { ProductRanking, type SearchFilters } from '../domain/product-ranking.js';
import type { ProductRecord } from '../domain/product-record.js';
import { toRecord, type ProductRow } from './mongo-product.repository.js';
import { PRODUCT_MODEL, type ProductDocument } from './product.schema.js';
import { PRODUCT_VECTOR_INDEX } from './product-vector-index.js';
import { searchFilter } from './search-filter.js';

/**
 * Candidates the HNSW graph explores per result. More candidates means
 * better recall at the cost of latency; 20x is the ratio MongoDB suggests.
 */
const CANDIDATES_PER_RESULT = 20;

@Injectable()
export class MongoProductRanking extends ProductRanking {
  constructor(@InjectModel(PRODUCT_MODEL) private readonly model: Model<ProductDocument>) {
    super();
  }

  async byMeaning(
    queryVector: number[],
    filters: SearchFilters,
    limit: number,
  ): Promise<ProductRecord[]> {
    const rows = await this.model.aggregate<ProductRow>([
      {
        $vectorSearch: {
          index: PRODUCT_VECTOR_INDEX,
          path: 'embedding',
          queryVector,
          numCandidates: limit * CANDIDATES_PER_RESULT,
          limit,
          filter: searchFilter(filters),
        },
      },
      { $project: { embedding: 0, embeddingMeta: 0 } },
    ]);
    return rows.map(toRecord);
  }

  async byText(text: string, filters: SearchFilters, limit: number): Promise<ProductRecord[]> {
    const rows = await this.model
      .find(
        { ...searchFilter(filters), $text: { $search: text } },
        { score: { $meta: 'textScore' } },
      )
      .sort({ score: { $meta: 'textScore' }, _id: 1 })
      .limit(limit)
      .lean<ProductRow[]>();
    return rows.map(toRecord);
  }
}
