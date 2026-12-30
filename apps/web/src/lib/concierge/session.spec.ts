import { describe, expect, it } from 'vitest';
import type { Turn } from './conversation';
import {
  clearConversation,
  loadConversation,
  saveConversation,
  SESSION_KEY,
  SESSION_TTL_MS,
} from './session';

const memoryStore = () => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
};

const answered: Turn = {
  id: 0,
  question: 'Flores para un aniversario',
  outcome: {
    kind: 'reply',
    reply: {
      message: 'Claro',
      recommendations: [],
      understood: { budget: null, excludeAllergens: [], deliveryDate: null, occasion: null },
      followUpQuestion: null,
    },
  },
};

describe('conversation kept for the tab', () => {
  it('comes back after a refresh', () => {
    const store = memoryStore();
    saveConversation(store, [answered], 0);

    expect(loadConversation(store, SESSION_TTL_MS - 1)).toEqual([answered]);
  });

  it('expires after an hour without use', () => {
    const store = memoryStore();
    saveConversation(store, [answered], 0);

    expect(loadConversation(store, SESSION_TTL_MS)).toEqual([]);
    expect(store.items.size).toBe(0);
  });

  it('turns an unfinished answer into a stopped one', () => {
    const store = memoryStore();
    saveConversation(store, [{ id: 1, question: 'Hola', outcome: null }], 0);

    expect(loadConversation(store, 1)).toEqual([
      { id: 1, question: 'Hola', outcome: { kind: 'error', code: 'stopped' } },
    ]);
  });

  it.each(['not json', '{"savedAt":0,"turns":[{"id":"a"}]}'])('discards %s', (stored) => {
    const store = memoryStore();
    store.setItem(SESSION_KEY, stored);

    expect(loadConversation(store, 1)).toEqual([]);
    expect(store.items.size).toBe(0);
  });

  it('is forgotten when cleared', () => {
    const store = memoryStore();
    saveConversation(store, [answered], 0);
    clearConversation(store);

    expect(loadConversation(store, 1)).toEqual([]);
  });
});
