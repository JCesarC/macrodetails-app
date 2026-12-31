import { describe, expect, it } from 'vitest';
import { InMemoryUsageCounters } from '../../../../test/support/in-memory-usage-counters.js';
import { DailyBudget } from './daily-budget.js';

const now = new Date('2026-12-27T18:00:30Z');
const later = (ms: number) => new Date(now.getTime() + ms);

describe('DailyBudget', () => {
  const setup = () => {
    const counters = new InMemoryUsageCounters();
    const budget = new DailyBudget(counters, { dailyUsd: 0.05, turnReserveUsd: 0.02 });
    const spent = () => counters.totals.get('spend:2026-12-27');
    return { budget, spent };
  };

  it('charges what each turn cost', async () => {
    const { budget, spent } = setup();

    await (await budget.reserve(now)).settle({ costUsd: 0.003, interrupted: false });

    expect(spent()).toBe(3_000);
  });

  it('stops turns that the rest of the budget cannot cover, even in parallel', async () => {
    const { budget, spent } = setup();

    const results = await Promise.allSettled([1, 2, 3].map(() => budget.reserve(now)));

    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled', 'rejected']);
    expect(results[2]).toMatchObject({ reason: { code: 'daily-limit' } });
    expect(spent()).toBe(40_000);
  });

  it('keeps the reservation when the real cost is not known', async () => {
    const { budget, spent } = setup();

    await (await budget.reserve(now)).settle({ costUsd: null, interrupted: false });
    await (await budget.reserve(now)).settle({ costUsd: 0.001, interrupted: true });

    expect(spent()).toBe(40_000);
  });

  it('starts over the next day in Campeche', async () => {
    const { budget } = setup();
    await budget.reserve(now);
    await budget.reserve(now);

    await expect(budget.reserve(later(24 * 3_600_000))).resolves.toBeDefined();
  });
});
