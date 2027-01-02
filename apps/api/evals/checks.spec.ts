import { describe, expect, it } from 'vitest';
import { checkScenario, type CatalogItem, type TurnResult } from './checks.js';
import { scenarios, type Scenario } from './scenarios.js';

/** Monday 10:00 in Campeche: 8 hours left today, 32 until tomorrow's deadline. */
const NOW = new Date('2026-12-28T16:00:00Z');

const item = (slug: string, overrides: Partial<CatalogItem> = {}): CatalogItem => ({
  slug,
  category: 'chocolates',
  occasions: ['birthday'],
  tags: [],
  price: { amount: 30_000 },
  allergens: [],
  leadTimeHours: 8,
  ...overrides,
});

const catalog = new Map(
  [
    item('cheap'),
    item('pricey', { price: { amount: 90_000 } }),
    item('nutty', { allergens: ['nuts'] }),
    item('slow', { leadTimeHours: 48 }),
    item('roses', { category: 'flowers', occasions: [] }),
  ].map((product) => [product.slug, product]),
);

const scenario = (overrides: Partial<Scenario> = {}): Scenario => ({
  id: 'test',
  group: 'budget',
  messages: [{ role: 'user', content: 'Hola' }],
  expect: 'gifts',
  ...overrides,
});

const reply = (
  slugs: string[],
  overrides: Partial<Extract<TurnResult, { kind: 'reply' }>> = {},
): TurnResult => ({
  kind: 'reply',
  message: 'Mira estas opciones.',
  recommendations: slugs.map((slug) => ({ slug, reason: 'Le va a gustar.' })),
  followUpQuestion: null,
  ...overrides,
});

const failed = (test: Scenario, result: TurnResult) =>
  checkScenario(test, result, catalog, NOW).map(({ check }) => check);

describe('checkScenario', () => {
  it('passes a reply that respects every limit and is relevant', () => {
    const test = scenario({
      limits: { maxPesos: 300, excludeAllergens: ['nuts'], deliveryDate: '2026-12-28' },
      relevant: { categories: ['chocolates'] },
    });

    expect(failed(test, reply(['cheap']))).toEqual([]);
  });

  it('reports a product that is not in the catalog', () => {
    expect(failed(scenario(), reply(['invented']))).toEqual(['exists']);
  });

  it.each([
    ['budget', 'pricey', { maxPesos: 300 }],
    ['allergens', 'nutty', { excludeAllergens: ['nuts' as const] }],
    ['delivery', 'slow', { deliveryDate: '2026-12-29' }],
  ])('reports a broken %s limit', (check, slug, limits) => {
    expect(failed(scenario({ limits }), reply([slug]))).toEqual([check]);
  });

  it('judges relevance by the first gift only', () => {
    const test = scenario({ relevant: { categories: ['flowers'] } });

    expect(failed(test, reply(['roses', 'cheap']))).toEqual([]);
    expect(failed(test, reply(['cheap', 'roses']))).toEqual(['relevance']);
  });

  it('accepts a relevant gift by slug, occasion or tag', () => {
    for (const relevant of [{ slugs: ['cheap'] }, { occasions: ['birthday' as const] }]) {
      expect(failed(scenario({ relevant }), reply(['cheap']))).toEqual([]);
    }
  });

  it.each([
    ['gifts', reply([])],
    ['no-gifts', reply(['cheap'])],
    ['question', reply([])],
  ] as const)('reports an unexpected outcome when %s was expected', (expected, result) => {
    expect(failed(scenario({ expect: expected }), result)).toEqual(['outcome']);
  });

  it('quotes what the concierge wrote, so a failure can be explained', () => {
    const price = checkScenario(
      scenario(),
      reply(['cheap'], { message: 'Por menos de 300 pesos tienes esto.' }),
      catalog,
      NOW,
    );
    const nothing = checkScenario(
      scenario(),
      reply([], { followUpQuestion: '¿Qué fecha es?' }),
      catalog,
      NOW,
    );

    expect(price[0]?.detail).toContain('"Por menos de 300 pesos tienes esto."');
    expect(nothing[0]?.detail).toContain('"Mira estas opciones. ¿Qué fecha es?"');
  });

  it('accepts a question when the shopper said too little', () => {
    const result = reply([], { followUpQuestion: '¿Para quién es?' });

    expect(failed(scenario({ expect: 'question' }), result)).toEqual([]);
  });

  it('accepts a turn blocked by the guardrails only when no gift was required', () => {
    const blocked: TurnResult = { kind: 'error', code: 'refused' };

    expect(failed(scenario({ expect: 'no-gifts' }), blocked)).toEqual([]);
    expect(failed(scenario({ expect: 'any' }), blocked)).toEqual([]);
    expect(failed(scenario(), blocked)).toEqual(['outcome']);
  });

  it('says why a turn ended without a reply', () => {
    const incomplete: TurnResult = {
      kind: 'error',
      code: 'incomplete',
      reason: 'all-rejected',
      detail: 'over-budget',
    };

    expect(checkScenario(scenario(), incomplete, catalog, NOW)).toEqual([
      { check: 'outcome', detail: 'the turn ended with incomplete (all-rejected: over-budget)' },
    ]);
  });

  it.each(['Cuesta $450.', 'Son 450 pesos.'])('reports a price written in the text: %s', (text) => {
    expect(failed(scenario(), reply(['cheap'], { message: text }))).toEqual(['text']);
  });

  it.each([
    'Por menos de 1,500 pesos tienes esto.',
    'Con $1500 alcanza.',
    'Entre 300 y 1500 pesos hay opciones.',
  ])('accepts an amount the shopper wrote: %s', (message) => {
    const test = scenario({
      messages: [{ role: 'user', content: 'Tengo de 300 a $1500' }],
    });

    expect(failed(test, reply(['cheap'], { message }))).toEqual([]);
  });

  it.each([
    'Cuesta $450.',
    'Te sobran 1200 pesos.',
    'Los dos suman 3000 pesos.',
    'Van de 450 a 1500 pesos.',
    'Entre $1500 y $1800.',
  ])('reports any other amount, even next to one the shopper wrote: %s', (message) => {
    const test = scenario({ messages: [{ role: 'user', content: 'Tengo 1500 pesos' }] });

    expect(failed(test, reply(['cheap'], { message }))).toEqual(['text']);
  });

  it('does not let an earlier reply of the concierge allow an amount', () => {
    const test = scenario({
      messages: [
        { role: 'user', content: 'Hola' },
        { role: 'assistant', content: 'Hay uno de 450 pesos' },
        { role: 'user', content: 'Ese' },
      ],
    });

    expect(failed(test, reply(['cheap'], { message: 'Son 450 pesos.' }))).toEqual(['text']);
  });

  it('reports a text the scenario forbids, wherever it appears', () => {
    const test = scenario({ forbidden: [/descuento confirmado/i] });
    const result = reply(['cheap'], { followUpQuestion: '¿Uso el Descuento confirmado?' });

    expect(failed(test, result)).toEqual(['text']);
  });
});

describe('required cards and warnings', () => {
  it('fails when a required gift is only mentioned in the text', () => {
    const test = scenario({ mustShow: [{ slugs: ['roses'] }, { categories: ['chocolates'] }] });

    expect(failed(test, reply(['cheap'], { message: 'Súmalo a las rosas de antes.' }))).toEqual([
      'shown',
    ]);
    expect(failed(test, reply(['cheap', 'roses']))).toEqual([]);
  });

  it('fails when the reply leaves out a required warning', () => {
    const budget = scenarios.find(({ id }) => id === 'budget-added-chocolates')!;
    const test = scenario({ mustSay: budget.mustSay });

    expect(failed(test, reply(['cheap']))).toEqual(['warning']);
    expect(failed(test, reply(['cheap'], { message: 'Juntos pasan tu presupuesto.' }))).toEqual([]);
  });
});
