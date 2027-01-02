import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import {
  ProductListQuerySchema,
  ProductPageSchema,
  ProductSchema,
  ProductSearchQuerySchema,
  ProductSearchResultSchema,
  SlugSchema,
  type Page,
  type Product,
  type ProductListQuery,
  type ProductSearchQuery,
  type ProductSearchResult,
  type ProductSummary,
} from '@macrodetails/contracts';
import { GetProductUseCase } from '../application/get-product.use-case.js';
import { ListProductsUseCase } from '../application/list-products.use-case.js';
import { SearchProductsUseCase } from '../application/search-products.use-case.js';
import { SearchRateLimitGuard } from './search-rate-limit.guard.js';

@Controller('products')
export class ProductsController {
  constructor(
    private readonly listProducts: ListProductsUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly searchProducts: SearchProductsUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List active products with search, filters, sorting and pagination' })
  @ApiOkResponse({
    description: 'One page of matching products',
    standardSchema: ProductPageSchema,
  })
  list(
    @Query({ schema: ProductListQuerySchema }) query: ProductListQuery,
  ): Promise<Page<ProductSummary>> {
    return this.listProducts.execute(query);
  }

  @Get('search')
  @UseGuards(SearchRateLimitGuard)
  @ApiOperation({
    summary: 'Search products by meaning and words, with exact filters',
    description:
      'Hybrid search: vector and text rankings fused with RRF. Category, occasion, price and ' +
      'excluded allergens are exact filters (unconfirmed allergens are excluded too). `mode` is `text` when embeddings are unavailable.',
  })
  @ApiOkResponse({ description: 'Best matches first', standardSchema: ProductSearchResultSchema })
  @ApiTooManyRequestsResponse({ description: 'This address searched too often; see Retry-After' })
  @ApiServiceUnavailableResponse({ description: 'The rate limit could not be checked' })
  search(
    @Query({ schema: ProductSearchQuerySchema }) query: ProductSearchQuery,
  ): Promise<ProductSearchResult> {
    return this.searchProducts.execute(query);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get an active product by slug' })
  @ApiOkResponse({ description: 'The product with its options', standardSchema: ProductSchema })
  @ApiNotFoundResponse({ description: 'No active product has this slug' })
  async getBySlug(@Param('slug', { schema: SlugSchema }) slug: string): Promise<Product> {
    const product = await this.getProduct.execute(slug);
    if (!product) throw new NotFoundException(`Product "${slug}" not found`);
    return product;
  }
}
