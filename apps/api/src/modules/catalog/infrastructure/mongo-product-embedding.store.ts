import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import type { ProductRecord } from '../domain/product-record.js';
import {
  ProductEmbeddingStore,
  type ProductEmbedding,
  type ProductEmbeddingCandidate,
  type VectorIndexChange,
} from '../domain/product-embedding.store.js';
import { PRODUCT_MODEL, type ProductDocument } from './product.schema.js';
import {
  PRODUCT_VECTOR_INDEX,
  productVectorIndexDefinition,
  type VectorIndexField,
} from './product-vector-index.js';

type CandidateRow = Pick<
  ProductDocument,
  'name' | 'description' | 'category' | 'occasions' | 'tags' | 'allergens' | 'embeddingMeta'
> & { _id: Types.ObjectId };

interface SearchIndexInfo {
  name: string;
  latestDefinition?: { fields?: VectorIndexField[] };
}

@Injectable()
export class MongoProductEmbeddingStore extends ProductEmbeddingStore {
  constructor(@InjectModel(PRODUCT_MODEL) private readonly model: Model<ProductDocument>) {
    super();
  }

  async listCandidates(): Promise<ProductEmbeddingCandidate[]> {
    const rows = await this.model
      .find(
        { active: true },
        {
          name: 1,
          description: 1,
          category: 1,
          occasions: 1,
          tags: 1,
          allergens: 1,
          'embeddingMeta.fingerprint': 1,
        },
      )
      .sort({ _id: 1 })
      .lean<CandidateRow[]>();

    return rows.map((row) => ({
      id: row._id.toString(),
      name: row.name,
      description: row.description,
      category: row.category,
      occasions: row.occasions as ProductRecord['occasions'],
      tags: row.tags,
      allergens: row.allergens as ProductRecord['allergens'],
      embeddedFingerprint: row.embeddingMeta?.fingerprint ?? null,
    }));
  }

  async save(productId: string, embedding: ProductEmbedding): Promise<void> {
    await this.model.updateOne(
      { _id: productId },
      {
        $set: {
          embedding: embedding.vector,
          embeddingMeta: {
            fingerprint: embedding.fingerprint,
            model: embedding.model,
            embeddedAt: new Date(),
          },
        },
      },
      { timestamps: false },
    );
  }

  async ensureVectorIndex(dimensions: number): Promise<VectorIndexChange> {
    const definition = productVectorIndexDefinition(dimensions);
    const [existing] = (await this.model.collection
      .listSearchIndexes(PRODUCT_VECTOR_INDEX)
      .toArray()) as SearchIndexInfo[];

    if (!existing) {
      await this.model.collection.createSearchIndex({
        name: PRODUCT_VECTOR_INDEX,
        type: 'vectorSearch',
        definition,
      });
      return 'created';
    }
    if (sameFields(existing.latestDefinition?.fields ?? [], definition.fields)) return 'unchanged';

    await this.model.collection.updateSearchIndex(PRODUCT_VECTOR_INDEX, definition);
    return 'updated';
  }
}

/** Compares only the keys we set: Atlas may add defaults to the stored definition. */
function sameFields(stored: VectorIndexField[], wanted: VectorIndexField[]): boolean {
  const normalize = (fields: VectorIndexField[]) =>
    fields
      .map(({ type, path, numDimensions, similarity }) => ({
        type,
        path,
        numDimensions,
        similarity,
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  return isDeepStrictEqual(normalize(stored), normalize(wanted));
}
