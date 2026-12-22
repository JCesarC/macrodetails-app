import { z } from 'zod';
import { SlugSchema } from '@macrodetails/contracts';
import type { GetProductUseCase } from '../../../catalog/index.js';
import { arrivesOn, earliestDeliveryDate } from '../../domain/delivery-date.js';
import { defineTool, type TurnContext } from './concierge-tool.js';

const MAX_PRODUCTS = 8;

/**
 * Availability is preparation time only. There are no orders to count yet,
 * so the daily capacity of a vendor is not checked.
 */
export function checkAvailabilityTool(getProduct: Pick<GetProductUseCase, 'execute'>) {
  const check = async (slug: string, date: string, { now, seen }: TurnContext) => {
    const product = seen.get(slug) ?? (await getProduct.execute(slug));
    if (!product) return { slug, exists: false };

    seen.set(slug, product);
    return {
      slug,
      exists: true,
      arrivesOnTime: arrivesOn(date, product.leadTimeHours, now),
      earliestDate: earliestDeliveryDate(product.leadTimeHours, now),
    };
  };

  return defineTool({
    name: 'check_availability',
    description:
      'Tells whether products can arrive on a day and, for each one, the earliest day it can ' +
      'arrive. It considers preparation time only and does not reserve anything. Use it when the ' +
      'shopper asks when something can arrive, or changes the date of products already found.',
    activity: 'checking-delivery',
    inputSchema: z.object({
      slugs: z.array(SlugSchema).min(1).max(MAX_PRODUCTS),
      deliveryDate: z.iso.date().describe('Day the gift must arrive, YYYY-MM-DD'),
    }),
    async execute({ slugs, deliveryDate }, turn) {
      return {
        products: await Promise.all(slugs.map((slug) => check(slug, deliveryDate, turn))),
      };
    },
  });
}
