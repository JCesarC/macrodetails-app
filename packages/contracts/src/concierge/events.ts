import { z } from 'zod';
import { ConciergeReplySchema } from './reply.js';

export const CONCIERGE_ACTIVITIES = [
  'searching-catalog',
  'reading-product',
  'checking-delivery',
] as const;

/**
 * `unavailable` the model could not be reached; `timeout` the turn took too
 * long; `refused` the model declined to answer; `incomplete` no answer
 * passed the catalog checks; `daily-limit` the budget of the day is spent.
 */
export const CONCIERGE_ERROR_CODES = [
  'unavailable',
  'timeout',
  'refused',
  'incomplete',
  'daily-limit',
] as const;

export const ConciergeActivitySchema = z.enum(CONCIERGE_ACTIVITIES);
export const ConciergeErrorCodeSchema = z.enum(CONCIERGE_ERROR_CODES);

/**
 * One server-sent event: `type` travels in the `event:` line and `data` as
 * JSON. A turn emits any number of `step` events and ends with exactly one
 * `reply` or `error`.
 */
export const ConciergeEventSchema = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('step'),
      data: z.object({ activity: ConciergeActivitySchema }),
    }),
    z.object({ type: z.literal('reply'), data: ConciergeReplySchema }),
    z.object({ type: z.literal('error'), data: z.object({ code: ConciergeErrorCodeSchema }) }),
  ])
  .meta({ id: 'ConciergeEvent' });

export type ConciergeActivity = z.infer<typeof ConciergeActivitySchema>;
export type ConciergeErrorCode = z.infer<typeof ConciergeErrorCodeSchema>;
export type ConciergeEvent = z.infer<typeof ConciergeEventSchema>;
