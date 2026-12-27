import { z } from 'zod';
import {
  AllergenSchema,
  CONCIERGE_MAX_RECOMMENDATIONS,
  OccasionSchema,
  SlugSchema,
} from '@macrodetails/contracts';

/**
 * What the model writes. It names products by slug only: prices, names and
 * photos are filled in from the catalog, so the model cannot get them wrong.
 */
export const ReplyDraftSchema = z.object({
  message: z
    .string()
    .min(1)
    .describe('Short reply in the language of the shopper. Never states prices.'),
  recommendations: z
    .array(
      z.object({
        slug: SlugSchema.describe('Slug exactly as a tool returned it'),
        reason: z.string().min(1).describe('One sentence: why this gift fits this person'),
      }),
    )
    .max(CONCIERGE_MAX_RECOMMENDATIONS)
    .describe('Best gift first. Empty when more information is needed or nothing fits.'),
  understood: z
    .object({
      budgetPesos: z.number().positive().nullable().describe('Highest price per gift, in pesos'),
      excludeAllergens: z.array(AllergenSchema),
      deliveryDate: z.iso.date().nullable(),
      occasion: OccasionSchema.nullable(),
    })
    .describe('Limits the shopper stated anywhere in the conversation. Null when not stated.'),
  followUpQuestion: z
    .string()
    .min(1)
    .nullable()
    .describe('The one question whose answer would most improve the recommendation, or null'),
});

export type ReplyDraft = z.infer<typeof ReplyDraftSchema>;
