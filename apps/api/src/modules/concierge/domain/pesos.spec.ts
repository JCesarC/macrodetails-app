import { describe, expect, it } from 'vitest';
import { centavosToPesos, pesosToCentavos } from './pesos.js';

describe('pesos', () => {
  it('converts to whole centavos even when the float is not exact', () => {
    expect(pesosToCentavos(600)).toBe(60000);
    expect(pesosToCentavos(19.99)).toBe(1999);
  });

  it('converts centavos back to pesos', () => {
    expect(centavosToPesos(35050)).toBe(350.5);
  });
});
