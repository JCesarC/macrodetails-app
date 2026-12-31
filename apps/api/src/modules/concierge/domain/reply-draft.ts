import { z } from 'zod';
import {
  AllergenSchema,
  CONCIERGE_MAX_RECOMMENDATIONS,
  OccasionSchema,
} from '@macrodetails/contracts';

/**
 * What the model writes. It names products by slug only: prices, names and
 * photos are filled in from the catalog, so the model cannot get them wrong.
 *
 * The order matters: the model writes the fields in this order, so the limits
 * and the gifts come before the text that depends on them.
 */
export const ReplyDraftSchema = z.object({
  understood: z
    .object({
      budgetPesos: z.number().positive().nullable().describe('Highest price per gift, in pesos'),
      excludeAllergens: z.array(AllergenSchema),
      deliveryDate: z.iso.date().nullable(),
      occasion: OccasionSchema.nullable(),
    })
    .describe('Limits the shopper stated anywhere in the conversation. Null when not stated.'),
  addsToEarlierGift: z
    .boolean()
    .describe(
      'True when the shopper asks to add something to a gift you showed before, so they want both. False when they want other options or only change a limit.',
    ),
  recommendations: z
    .array(
      z.object({
        // Any text: `groundReply` rejects a wrong slug without losing the other gifts.
        slug: z
          .string()
          .describe('Slug exactly as a tool returned it: lowercase letters, digits and dashes'),
        reason: z.string().min(1).describe('One sentence: why this gift fits this person'),
      }),
    )
    .max(CONCIERGE_MAX_RECOMMENDATIONS)
    .describe(
      'Best gift first. Empty only when nothing fits, there is nothing to search for yet, or the message is not about finding a gift.',
    ),
  message: z
    .string()
    .min(1)
    .describe('Short reply in the language of the shopper. Never states prices.'),
  followUpQuestion: z
    .string()
    .min(1)
    .nullable()
    .describe('The one question whose answer would most improve the recommendation, or null'),
});

export type ReplyDraft = z.infer<typeof ReplyDraftSchema>;
