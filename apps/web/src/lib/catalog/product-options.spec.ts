import { describe, expect, it } from 'vitest';
import type { ProductOption } from '@macrodetails/contracts';
import { initialSelections } from './product-options';

const size: ProductOption = {
  type: 'select',
  key: 'size',
  label: 'Tamaño',
  required: true,
  choices: [
    { value: '12', label: '12 rosas', priceDelta: 0 },
    { value: '24', label: '24 rosas', priceDelta: 45000 },
  ],
};
const wrap: ProductOption = { ...size, key: 'wrap', required: false };
const message: ProductOption = {
  type: 'text',
  key: 'card-message',
  label: 'Mensaje',
  required: true,
  maxLength: 200,
};

describe('initialSelections', () => {
  it('preselects the first choice of each required select', () => {
    expect(initialSelections([size])).toEqual({ size: '12' });
  });

  it('leaves optional selects and text options empty', () => {
    expect(initialSelections([size, wrap, message])).toEqual({ size: '12' });
  });

  it('returns no selections when the product has no options', () => {
    expect(initialSelections([])).toEqual({});
  });
});
