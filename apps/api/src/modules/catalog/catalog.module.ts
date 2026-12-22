import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EmbeddingsModule } from '../embeddings/index.js';
import { VendorsModule } from '../vendors/index.js';
import { EmbedProductsUseCase } from './application/embed-products.use-case.js';
import { GetProductUseCase } from './application/get-product.use-case.js';
import { ListProductsUseCase } from './application/list-products.use-case.js';
import { SearchProductsUseCase } from './application/search-products.use-case.js';
import { ProductEmbeddingStore } from './domain/product-embedding.store.js';
import { ProductRanking } from './domain/product-ranking.js';
import { ProductRepository } from './domain/product.repository.js';
import { MongoProductEmbeddingStore } from './infrastructure/mongo-product-embedding.store.js';
import { MongoProductRanking } from './infrastructure/mongo-product-ranking.js';
import { MongoProductRepository } from './infrastructure/mongo-product.repository.js';
import { PRODUCT_MODEL, ProductSchema } from './infrastructure/product.schema.js';
import { ProductsController } from './presentation/products.controller.js';

@Module({
  imports: [
    VendorsModule,
    EmbeddingsModule,
    MongooseModule.forFeature([{ name: PRODUCT_MODEL, schema: ProductSchema }]),
  ],
  controllers: [ProductsController],
  providers: [
    ListProductsUseCase,
    GetProductUseCase,
    EmbedProductsUseCase,
    SearchProductsUseCase,
    { provide: ProductRepository, useClass: MongoProductRepository },
    { provide: ProductEmbeddingStore, useClass: MongoProductEmbeddingStore },
    { provide: ProductRanking, useClass: MongoProductRanking },
  ],
  exports: [EmbedProductsUseCase, GetProductUseCase, SearchProductsUseCase],
})
export class CatalogModule {}
