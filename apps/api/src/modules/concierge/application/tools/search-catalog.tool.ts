import { z } from 'zod';
import { AllergenSchema, CategorySchema, OccasionSchema } from '@macrodetails/contracts';
import type { SearchProductsUseCase } from '../../../catalog/index.js';
import { campecheDay } from '../../domain/delivery-date.js';
import { maxLeadTimeHours } from '../../domain/delivery-deadline.js';
import { orderForVariety } from '../../domain/order-for-variety.js';
import { pesosToCentavos } from '../../domain/pesos.js';
import { defineTool, ToolInputError } from './concierge-tool.js';
import { toProductView } from './product-view.js';

const MAX_RESULTS = 8;

/** Searching past what is returned leaves room to bring in other vendors and unseen gifts. */
const CANDIDATES = MAX_RESULTS * 2;

const SearchCatalogInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe('What the gift is like, in Spanish: who it is for, tastes, style, kind of product'),
  category: CategorySchema.nullable().describe('Only when the shopper asks for one kind of gift'),
  occasion: OccasionSchema.nullable().describe(
    'Leaves out products not tagged with it, so use null if results are few',
  ),
  maxPricePesos: z.number().positive().nullable().describe('Budget per gift, in pesos'),
  excludeAllergens: z.array(AllergenSchema).describe('Allergens the person cannot have'),
  deliveryDate: z.iso.date().nullable().describe('Day the gift must arrive, YYYY-MM-DD'),
});

export function searchCatalogTool(search: Pick<SearchProductsUseCase, 'findProducts'>) {
  return defineTool({
    name: 'search_catalog',
    description:
      'Searches the gift catalog by meaning and by words. Price, allergens and delivery date are ' +
      'exact filters: a product that breaks one is never returned. Always pass every limit the ' +
      'shopper stated, in every search. Call it before recommending anything. An empty list means ' +
      'that no product respects all the limits.',
    activity: 'searching-catalog',
    inputSchema: SearchCatalogInputSchema,
    async execute(input, { now, seen, shown }) {
      const { products, mode } = await search.findProducts({
        q: input.query,
        category: input.category ?? undefined,
        occasion: input.occasion ?? undefined,
        maxPrice: input.maxPricePesos === null ? undefined : pesosToCentavos(input.maxPricePesos),
        excludeAllergens: input.excludeAllergens,
        maxLeadTimeHours:
          input.deliveryDate === null ? undefined : hoursUntil(input.deliveryDate, now),
        limit: CANDIDATES,
      });
      const results = orderForVariety(products, shown).slice(0, MAX_RESULTS);
      for (const product of results) seen.set(product.slug, product);
      return {
        mode,
        products: results.map((product) => ({
          ...toProductView(product),
          alreadyShown: shown.has(product.slug),
        })),
      };
    },
  });
}

function hoursUntil(deliveryDate: string, now: Date): number {
  const hours = maxLeadTimeHours(deliveryDate, now);
  if (hours === null) {
    throw new ToolInputError(
      `Nothing can arrive on ${deliveryDate}: its deadline has passed. Today is ${campecheDay(now)}.`,
    );
  }
  return hours;
}
