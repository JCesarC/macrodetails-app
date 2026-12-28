import { describe, expect, it } from 'vitest';
import { ConciergeRequestSchema, type ConciergeReply } from '@macrodetails/contracts';
import { toRequestMessages, type Turn } from './conversation';

const reply = (message: string): ConciergeReply => ({
  message,
  recommendations: [],
  understood: { budget: null, excludeAllergens: [], deliveryDate: null, occasion: null },
  followUpQuestion: '¿Para quién es?',
});

const answered = (id: number, message = 'Claro'): Turn => ({
  id,
  question: `Pregunta ${id}`,
  outcome: { kind: 'reply', reply: reply(message) },
});

describe('toRequestMessages', () => {
  it('sends past answers before the new question', () => {
    expect(toRequestMessages([answered(1)], 'Otra')).toEqual([
      { role: 'user', content: 'Pregunta 1' },
      { role: 'assistant', content: 'Claro\n¿Para quién es?' },
      { role: 'user', content: 'Otra' },
    ]);
  });

  it('leaves out turns that failed', () => {
    const failed: Turn = { id: 1, question: 'Hola', outcome: { kind: 'error', code: 'timeout' } };

    expect(toRequestMessages([failed], 'Hola')).toEqual([{ role: 'user', content: 'Hola' }]);
  });

  it('stays within the contract in a long conversation with long answers', () => {
    const turns = Array.from({ length: 30 }, (_, id) => answered(id, 'a'.repeat(3000)));
    const messages = toRequestMessages(turns, 'Otra');

    expect(ConciergeRequestSchema.safeParse({ messages }).success).toBe(true);
    expect(messages.at(-3)?.content).toBe('Pregunta 29');
  });
});
