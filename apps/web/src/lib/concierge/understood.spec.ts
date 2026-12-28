import { describe, expect, it } from 'vitest';
import { getMessages } from '@/i18n';
import { describeUnderstood } from './understood';

const { concierge, catalog } = getMessages();
const labels = {
  understood: concierge.understood,
  allergens: catalog.allergens,
  occasions: catalog.occasions,
};

describe('describeUnderstood', () => {
  it('lists each limit, keeping the delivery day as written', () => {
    const texts = describeUnderstood(
      {
        budget: { amount: 60000, currency: 'MXN' },
        excludeAllergens: ['nuts'],
        deliveryDate: '2026-12-31',
        occasion: 'birthday',
      },
      labels,
    );

    expect(texts).toEqual([
      'Cumpleaños',
      'Hasta $600 por producto',
      'Sin nueces',
      'Para el 31 de diciembre',
    ]);
  });

  it('is empty when nothing was stated', () => {
    const nothing = { budget: null, excludeAllergens: [], deliveryDate: null, occasion: null };

    expect(describeUnderstood(nothing, labels)).toEqual([]);
  });
});
