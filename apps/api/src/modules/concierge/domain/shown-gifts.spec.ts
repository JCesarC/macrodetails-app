import { describe, expect, it } from 'vitest';
import { shownGifts } from './shown-gifts.js';

describe('shownGifts', () => {
  it('reads the slugs of earlier answers and ignores what the shopper wrote', () => {
    const shown = shownGifts([
      { role: 'user', content: 'Como la (vela-aromatica)' },
      { role: 'assistant', content: 'Mira:\n1. Taza (taza-foto)\n2. Llavero (llavero)' },
    ]);

    expect([...shown]).toEqual(['taza-foto', 'llavero']);
  });
});
