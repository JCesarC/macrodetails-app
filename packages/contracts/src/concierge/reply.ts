import { z } from 'zod';
import { ProductSummarySchema } from '../catalog/product.js';
import { AllergenSchema, OccasionSchema } from '../catalog/taxonomy.js';
import { MoneySchema } from '../common/primitives.js';

export const CONCIERGE_MAX_RECOMMENDATIONS = 4;

export const ConciergeRecommendationSchema = z.object({
  product: ProductSummarySchema,
  /** Why this gift fits, written for the shopper. */
  reason: z.string().min(1),
});

/**
 * The hard limits the concierge read in the conversation. The web can show
 * them, so the shopper notices when one was misunderstood.
 */
export const ConciergeUnderstoodSchema = z.object({
  /** Highest price per product. */
  budget: MoneySchema.nullable(),
  excludeAllergens: z.array(AllergenSchema),
  /** Calendar day in Campeche, `YYYY-MM-DD`. */
  deliveryDate: z.iso.date().nullable(),
  occasion: OccasionSchema.nullable(),
});

export const ConciergeReplySchema = z
  .object({
    message: z.string().min(1),
    recommendations: z.array(ConciergeRecommendationSchema).max(CONCIERGE_MAX_RECOMMENDATIONS),
    understood: ConciergeUnderstoodSchema,
    followUpQuestion: z.string().min(1).nullable(),
  })
  .meta({ id: 'ConciergeReply' });

export type ConciergeRecommendation = z.infer<typeof ConciergeRecommendationSchema>;
export type ConciergeUnderstood = z.infer<typeof ConciergeUnderstoodSchema>;
export type ConciergeReply = z.infer<typeof ConciergeReplySchema>;
