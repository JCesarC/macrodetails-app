import { z } from 'zod';
import { SlugSchema } from '@macrodetails/contracts';
import type { GetProductUseCase } from '../../../catalog/index.js';
import { defineTool, ToolInputError } from './concierge-tool.js';
import { toOptionViews, toProductView } from './product-view.js';

export function getProductTool(getProduct: Pick<GetProductUseCase, 'execute'>) {
  return defineTool({
    name: 'get_product',
    description:
      'Reads one product with its options (size, color, card text) and what each choice adds to ' +
      'the price. Use it to recommend again a gift from an earlier message, and when the shopper ' +
      'asks about customizing a product or about its details.',
    activity: 'reading-product',
    inputSchema: z.object({
      slug: SlugSchema.describe('Slug as search_catalog or an earlier message wrote it'),
    }),
    async execute({ slug }, { seen }) {
      const product = await getProduct.execute(slug);
      if (!product) throw new ToolInputError(`No active product has the slug "${slug}"`);
      seen.set(product.slug, product);
      return { ...toProductView(product), options: toOptionViews(product) };
    },
  });
}
