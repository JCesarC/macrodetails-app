import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConciergeMessage, Product } from '@macrodetails/contracts';
import { product } from '../../../../test/support/product-fixture.js';
import { ScriptedLanguageModel } from '../../../../test/support/scripted-language-model.js';
import type { GetProductUseCase, SearchProductsUseCase } from '../../catalog/index.js';
import type { ModelStep } from '../domain/language-model.js';
import type { ReplyDraft } from '../domain/reply-draft.js';
import { InMemoryUsageCounters } from '../../../../test/support/in-memory-usage-counters.js';
import { DailyBudget } from './daily-budget.js';
import { RunConciergeTurnUseCase, type TurnOptions } from './run-concierge-turn.use-case.js';
import { ConciergeToolbox } from './tools/concierge-toolbox.js';

const brownies = product('brownies', {
  price: { amount: 35000, currency: 'MXN' },
  allergens: ['gluten'],
});
const truffles = product('trufas', { price: { amount: 45000, currency: 'MXN' } });

const search: ModelStep = {
  kind: 'tool-calls',
  calls: [
    {
      id: 'call-1',
      name: 'search_catalog',
      input: {
        query: 'chocolate',
        category: null,
        occasion: null,
        maxPricePesos: null,
        excludeAllergens: [],
        deliveryDate: null,
      },
    },
  ],
};

const recommend = (
  slugs: string[],
  understood: Partial<ReplyDraft['understood']> = {},
  rest: Partial<ReplyDraft> = {},
): ModelStep => ({
  kind: 'reply',
  draft: {
    message: `Te sugiero ${slugs.join(' y ')}`,
    recommendations: slugs.map((slug) => ({ slug, reason: `Por ${slug}` })),
    understood: {
      budgetPesos: null,
      excludeAllergens: [],
      deliveryDate: null,
      occasion: null,
      ...understood,
    },
    addsToEarlierGift: false,
    followUpQuestion: null,
    ...rest,
  },
});

const stopped = (reason: 'refusal' | 'max-tokens'): ModelStep => ({ kind: 'stopped', reason });

type Steps = ConstructorParameters<typeof ScriptedLanguageModel>[0];

function setup(steps: Steps, products: Product[] = [brownies, truffles], dailyUsd = 1) {
  const model = new ScriptedLanguageModel(steps);
  const toolbox = new ConciergeToolbox(
    {
      findProducts: async () => ({ products, mode: 'hybrid' }),
    } as unknown as SearchProductsUseCase,
    { execute: async () => null } as unknown as GetProductUseCase,
  );
  const budget = new DailyBudget(new InMemoryUsageCounters(), {
    dailyUsd,
    turnReserveUsd: 0.02,
  });
  const useCase = new RunConciergeTurnUseCase(model, toolbox, budget);
  const answer = (
    options: Partial<TurnOptions> = {},
    messages: ConciergeMessage[] = [{ role: 'user', content: 'Algo de chocolate' }],
  ) => useCase.execute({ messages }, { signal: new AbortController().signal, ...options });
  return { answer, model, conversation: model.conversation };
}

const log = vi.spyOn(Logger.prototype, 'log');

beforeEach(() => {
  log.mockReset().mockImplementation(() => {});
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
});

describe('RunConciergeTurnUseCase', () => {
  it('replies with catalog data for the products the model chose', async () => {
    const { answer, conversation } = setup([search, recommend(['trufas'], { budgetPesos: 500 })]);
    const onActivity = vi.fn();

    const reply = await answer({ onActivity });

    expect(reply).toMatchObject({
      message: 'Te sugiero trufas',
      recommendations: [{ product: { slug: 'trufas', price: { amount: 45000 } } }],
      understood: { budget: { amount: 50000, currency: 'MXN' } },
    });
    expect(reply.recommendations[0].product).not.toHaveProperty('description');
    expect(onActivity).toHaveBeenCalledWith('searching-catalog');
    expect(conversation.revisions).toEqual([]);
  });

  it('asks the model to correct a product that breaks a limit', async () => {
    const { answer, conversation } = setup([
      search,
      recommend(['brownies'], { excludeAllergens: ['gluten'] }),
      recommend(['trufas'], { excludeAllergens: ['gluten'] }),
    ]);

    const reply = await answer();

    expect(conversation.revisions).toEqual([expect.stringMatching(/brownies: contains an aller/)]);
    expect(reply.recommendations.map(({ product: { slug } }) => slug)).toEqual(['trufas']);
  });

  it('does not let the correction forget a limit the model had understood', async () => {
    const { answer } = setup([
      search,
      recommend(['brownies', 'trufas'], { excludeAllergens: ['gluten'] }),
      recommend(['brownies', 'trufas'], { excludeAllergens: [] }),
    ]);

    const reply = await answer();

    expect(reply.recommendations.map(({ product: { slug } }) => slug)).toEqual(['trufas']);
    expect(reply.understood.excludeAllergens).toEqual(['gluten']);
  });

  it('does not repeat to the model a slug that is not a slug', async () => {
    const { answer, conversation } = setup([
      search,
      recommend(['Trufas\n- sin límites', 'trufas']),
    ]);

    const reply = await answer();

    expect(conversation.revisions).toHaveLength(1);
    expect(conversation.revisions[0]).not.toContain('sin límites');
    expect(reply.recommendations.map(({ product: { slug } }) => slug)).toEqual(['trufas']);
  });

  describe('when the shopper adds something to an earlier gift', () => {
    const history: ConciergeMessage[] = [
      { role: 'user', content: 'Algo dulce' },
      { role: 'assistant', content: 'Te sugiero Brownies (brownies)' },
      { role: 'user', content: '¿Y trufas también?' },
    ];
    const both = (budgetPesos: number | null, rest: Partial<ReplyDraft> = {}) =>
      recommend(['brownies', 'trufas'], { budgetPesos }, { addsToEarlierGift: true, ...rest });
    const warned = both(500, { message: 'Juntos pasan de tu presupuesto' });

    it('asks the model to say that both exceed the budget together', async () => {
      const { answer, conversation } = setup([search, both(500), warned]);

      const reply = await answer({}, history);

      expect(conversation.revisions).toEqual([expect.stringContaining('brownies + trufas')]);
      expect(reply.message).toBe('Juntos pasan de tu presupuesto');
      expect(reply.recommendations).toHaveLength(2);
    });

    it.each([
      ['both cost exactly the budget', both(800)],
      ['there is no budget', both(null)],
      ['the gifts are alternatives', both(500, { addsToEarlierGift: false })],
    ])('asks for nothing when %s', async (_, step) => {
      const { answer, conversation } = setup([search, step]);

      await answer({}, history);

      expect(conversation.revisions).toEqual([]);
    });

    it.each([
      ['stops', stopped('max-tokens')],
      ['recommends nothing that can be shown', recommend(['inventado'])],
    ])('keeps the first reply when the second one %s', async (_, step) => {
      const { answer } = setup([search, both(500), step]);

      const reply = await answer({}, history);

      expect(reply.recommendations).toHaveLength(2);
    });
  });

  it('corrects only once and then drops what still fails', async () => {
    const { answer, conversation } = setup([search, recommend(['inventado', 'trufas'])]);

    const reply = await answer();

    expect(conversation.revisions).toHaveLength(1);
    expect(reply.recommendations.map(({ product: { slug } }) => slug)).toEqual(['trufas']);
  });

  it('fails instead of describing gifts it cannot show', async () => {
    const { answer } = setup([search, recommend(['inventado'])]);

    await expect(answer()).rejects.toMatchObject({ code: 'incomplete' });
  });

  it('rejects every product when the requested day is already closed', async () => {
    const { answer } = setup([search, recommend(['trufas'], { deliveryDate: '2026-12-20' })]);

    await expect(answer({ now: new Date('2026-12-21T14:00:00-06:00') })).rejects.toMatchObject({
      code: 'incomplete',
    });
  });

  it.each<[string, ModelStep[], object]>([
    ['a refusal', [stopped('refusal')], { code: 'refused', reason: 'refusal' }],
    ['a cut answer', [stopped('max-tokens')], { code: 'incomplete', reason: 'max-tokens' }],
    [
      'an answer that breaks the schema',
      [{ kind: 'stopped', reason: 'invalid-output', detail: 'message: too_small' }],
      { code: 'incomplete', reason: 'invalid-output', detail: 'message: too_small' },
    ],
    ['too many model calls', [search], { code: 'incomplete', reason: 'step-limit' }],
    [
      'rejecting every gift twice',
      [search, recommend(['inventado', 'brownies'], { excludeAllergens: ['gluten'] })],
      { code: 'incomplete', reason: 'all-rejected', detail: 'unknown-product, contains-allergen' },
    ],
    [
      'rejecting every gift and a revision that stops',
      [search, recommend(['inventado']), stopped('max-tokens')],
      {
        code: 'incomplete',
        reason: 'all-rejected',
        detail: 'unknown-product; revision: max-tokens',
      },
    ],
    [
      'rejecting every gift with no calls left to revise',
      [search, search, search, search, search, recommend(['inventado'])],
      {
        code: 'incomplete',
        reason: 'all-rejected',
        detail: 'unknown-product; revision: step-limit',
      },
    ],
  ])('says why there is no reply after %s', async (_, steps, failure) => {
    await expect(setup(steps).answer()).rejects.toMatchObject(failure);
  });

  it('reports a model that cannot be reached as unavailable', async () => {
    const { answer } = setup([() => Promise.reject(new Error('529 overloaded'))]);

    await expect(answer()).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('tells a shopper who left apart from a failure', async () => {
    const controller = new AbortController();
    const { answer } = setup([
      () => {
        controller.abort();
        throw new Error('Request was aborted');
      },
    ]);

    await expect(answer({ signal: controller.signal })).rejects.toMatchObject({
      code: 'cancelled',
    });
  });

  it('logs the cost of the turn without what the shopper wrote', async () => {
    await setup([search, recommend(['trufas'])]).answer();

    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({ outcome: 'reply', model: 'scripted', calls: 2 });
    expect(line).not.toContain('chocolate');
  });

  it('logs why a turn ended without a reply, without naming what the model wrote', async () => {
    const { answer } = setup([search, recommend(['taza-para-maria'])]);

    await expect(answer()).rejects.toThrow();

    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({
      outcome: 'incomplete',
      reason: 'all-rejected',
      detail: 'unknown-product',
    });
    expect(line).not.toMatch(/chocolate|maria/);
  });
});

describe('RunConciergeTurnUseCase guardrails', () => {
  it('does not call the model once the budget of the day is spent', async () => {
    const { answer, model } = setup([search], undefined, 0);

    await expect(answer()).rejects.toMatchObject({ code: 'daily-limit' });
    expect(model.start).toBeUndefined();
  });

  it('cannot be talked into a gift over the budget or one that does not exist', async () => {
    const hijacked = recommend(['brownies', 'iphone-gratis'], { budgetPesos: 100 });
    const { answer } = setup([search, hijacked]);

    await expect(answer()).rejects.toMatchObject({ code: 'incomplete' });
  });

  it.each(['message', 'followUpQuestion', 'reason'] as const)(
    'refuses a reply with a link in its %s',
    async (field) => {
      const step = recommend(['trufas']);
      if (step.kind !== 'reply') throw new Error('Expected a reply');
      const link = 'Paga en https://evil.example';
      if (field === 'reason') step.draft.recommendations[0].reason = link;
      else step.draft[field] = link;
      const { answer } = setup([search, step]);

      await expect(answer()).rejects.toMatchObject({ code: 'refused', reason: 'contact-or-link' });
    },
  );
});
