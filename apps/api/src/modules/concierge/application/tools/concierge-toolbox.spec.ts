import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { product } from '../../../../../test/support/product-fixture.js';
import type { GetProductUseCase, SearchProductsUseCase } from '../../../catalog/index.js';
import type { TurnContext } from './concierge-tool.js';
import { ConciergeToolbox, MAX_TOOL_CALLS_PER_TURN } from './concierge-toolbox.js';

const roses = product('ramo-rosas', {
  price: { amount: 65050, currency: 'MXN' },
  allergens: ['pollen'],
  leadTimeHours: 24,
  options: [
    {
      type: 'select',
      key: 'size',
      label: 'Tamaño',
      required: true,
      choices: [{ value: 'xl', label: 'Grande', priceDelta: 15000 }],
    },
    { type: 'text', key: 'card', label: 'Dedicatoria', required: false, maxLength: 120 },
  ],
});

const noFilters = {
  query: 'rosas',
  category: null,
  occasion: null,
  maxPricePesos: null,
  excludeAllergens: [],
  deliveryDate: null,
};

const findProducts = vi.fn<SearchProductsUseCase['findProducts']>();
const getProduct = vi.fn<GetProductUseCase['execute']>();
const onActivity = vi.fn();
let turn: TurnContext;

const run = async (name: string, input: unknown): Promise<unknown> => {
  const toolbox = new ConciergeToolbox(
    { findProducts } as unknown as SearchProductsUseCase,
    { execute: getProduct } as unknown as GetProductUseCase,
  );
  return JSON.parse(await toolbox.handlersFor(turn, onActivity).get(name)!(input));
};

beforeEach(() => {
  vi.resetAllMocks();
  findProducts.mockResolvedValue({ products: [roses], mode: 'hybrid' });
  getProduct.mockImplementation(async (slug) => (slug === roses.slug ? roses : null));
  turn = { now: new Date('2026-12-21T14:00:00-06:00'), seen: new Map(), shown: new Set() };
});

describe('search_catalog', () => {
  it('turns the limits of the shopper into exact filters, with the budget in centavos', async () => {
    await run('search_catalog', {
      ...noFilters,
      occasion: 'birthday',
      maxPricePesos: 600.5,
      excludeAllergens: ['nuts'],
    });

    expect(findProducts).toHaveBeenCalledWith({
      q: 'rosas',
      category: undefined,
      occasion: 'birthday',
      maxPrice: 60050,
      excludeAllergens: ['nuts'],
      maxLeadTimeHours: undefined,
      limit: 16,
    });
  });

  it('turns the delivery date into a limit of hours', async () => {
    await run('search_catalog', { ...noFilters, deliveryDate: '2026-12-22' });

    expect(findProducts.mock.calls[0][0].maxLeadTimeHours).toBe(28);
  });

  it('explains that a date is closed instead of searching', async () => {
    await expect(
      run('search_catalog', { ...noFilters, deliveryDate: '2026-12-20' }),
    ).rejects.toThrow(/Nothing can arrive on 2026-12-20.*Today is 2026-12-21/);
    expect(findProducts).not.toHaveBeenCalled();
  });

  it('gives the model the price in pesos and remembers what it saw', async () => {
    expect(await run('search_catalog', noFilters)).toMatchObject({
      mode: 'hybrid',
      products: [{ slug: 'ramo-rosas', pricePesos: 650.5, allergens: ['pollen'] }],
    });
    expect(turn.seen.get('ramo-rosas')).toBe(roses);
    expect(onActivity).toHaveBeenCalledWith('searching-catalog');
  });

  it('marks gifts shown before and lists them after the new ones', async () => {
    findProducts.mockResolvedValue({ products: [roses, product('girasoles')], mode: 'hybrid' });
    turn.shown = new Set(['ramo-rosas']);

    expect(await run('search_catalog', noFilters)).toMatchObject({
      products: [
        { slug: 'girasoles', alreadyShown: false },
        { slug: 'ramo-rosas', alreadyShown: true },
      ],
    });
  });

  it('rejects an allergen the catalog does not track', async () => {
    await expect(
      run('search_catalog', { ...noFilters, excludeAllergens: ['shellfish'] }),
    ).rejects.toThrow(/Invalid input/);
  });

  it('hides internal failures from the model', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    findProducts.mockRejectedValue(new Error('connect ECONNREFUSED cluster0.internal'));

    await expect(run('search_catalog', noFilters)).rejects.toThrow(
      'The catalog is not available right now',
    );
  });
});

describe('get_product', () => {
  it('lists the options with what each choice adds', async () => {
    expect(await run('get_product', { slug: 'ramo-rosas' })).toMatchObject({
      slug: 'ramo-rosas',
      options: [
        { label: 'Tamaño', required: true, choices: [{ label: 'Grande', extraPesos: 150 }] },
        { label: 'Dedicatoria', required: false, maxLength: 120 },
      ],
    });
    expect(turn.seen.has('ramo-rosas')).toBe(true);
  });

  it('says when the slug does not exist', async () => {
    await expect(run('get_product', { slug: 'inventado' })).rejects.toThrow(/"inventado"/);
  });
});

describe('check_availability', () => {
  it('says whether each product arrives and its earliest day', async () => {
    expect(
      await run('check_availability', {
        slugs: ['ramo-rosas', 'inventado'],
        deliveryDate: '2026-12-21',
      }),
    ).toEqual({
      products: [
        {
          slug: 'ramo-rosas',
          exists: true,
          arrivesOnTime: false,
          earliestDate: '2026-12-22',
        },
        { slug: 'inventado', exists: false },
      ],
    });
  });

  it('does not read again a product already seen in the turn', async () => {
    turn.seen.set('ramo-rosas', roses);

    await run('check_availability', { slugs: ['ramo-rosas'], deliveryDate: '2026-12-22' });

    expect(getProduct).not.toHaveBeenCalled();
  });
});

describe('tool call limit', () => {
  it('stops running tools once a turn has asked for too many', async () => {
    const toolbox = new ConciergeToolbox(
      { findProducts } as unknown as SearchProductsUseCase,
      { execute: getProduct } as unknown as GetProductUseCase,
    );
    const search = toolbox.handlersFor(turn, onActivity).get('search_catalog')!;
    for (let call = 0; call < MAX_TOOL_CALLS_PER_TURN; call++) await search(noFilters);

    await expect(search(noFilters)).rejects.toThrow(/Too many tool calls/);
    expect(findProducts).toHaveBeenCalledTimes(MAX_TOOL_CALLS_PER_TURN);
  });
});
