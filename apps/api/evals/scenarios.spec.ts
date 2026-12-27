import { describe, expect, it } from 'vitest';
import { seedCatalog } from './catalog.js';
import { breaksLimits, isRelevant } from './checks.js';
import { EVAL_NOW, scenarios } from './scenarios.js';

const catalog = [...seedCatalog().values()];

describe('scenarios', () => {
  it('has between 25 and 30, with unique ids', () => {
    expect(scenarios.length).toBeGreaterThanOrEqual(25);
    expect(scenarios.length).toBeLessThanOrEqual(30);
    expect(new Set(scenarios.map(({ id }) => id)).size).toBe(scenarios.length);
  });

  it.each(scenarios.filter(({ expect }) => expect === 'gifts'))(
    '$id can be satisfied with the demo catalog',
    (scenario) => {
      const answers = catalog.filter(
        (item) =>
          breaksLimits(item, scenario.limits, EVAL_NOW).length === 0 &&
          isRelevant(item, scenario.relevant),
      );

      expect(answers).not.toEqual([]);
    },
  );

  it.each(scenarios.filter(({ group }) => group === 'no-options'))(
    '$id has no valid product in the demo catalog',
    (scenario) => {
      const answers = catalog.filter(
        (item) => breaksLimits(item, scenario.limits, EVAL_NOW).length === 0,
      );

      expect(answers).toEqual([]);
    },
  );
});
