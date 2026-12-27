import { z } from 'zod';

export const CONCIERGE_MAX_MESSAGES = 20;
export const CONCIERGE_MAX_MESSAGE_LENGTH = 2000;

export const ConciergeMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(CONCIERGE_MAX_MESSAGE_LENGTH),
});

/**
 * The whole conversation so far, oldest message first. The API keeps no
 * history, so the client sends it on every turn and drops the oldest
 * messages once it reaches the limit.
 */
export const ConciergeRequestSchema = z
  .object({
    messages: z.array(ConciergeMessageSchema).min(1).max(CONCIERGE_MAX_MESSAGES),
  })
  .refine(({ messages }) => messages.at(0)?.role === 'user' && messages.at(-1)?.role === 'user', {
    message: 'The first and the last message must come from the user',
    path: ['messages'],
  })
  .meta({ id: 'ConciergeRequest' });

export type ConciergeMessage = z.infer<typeof ConciergeMessageSchema>;
export type ConciergeRequest = z.infer<typeof ConciergeRequestSchema>;
