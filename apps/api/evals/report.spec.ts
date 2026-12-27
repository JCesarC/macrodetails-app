import { describe, expect, it } from 'vitest';
import { gate, renderReport, summarize, type ScenarioResult } from './report.js';

const passed = (id: string): ScenarioResult => ({ id, group: 'budget', failures: [] });
const failed = (id: string, check: 'budget' | 'relevance'): ScenarioResult => ({
  id,
  group: 'budget',
  failures: [{ check, detail: 'broken' }],
});
const errored: ScenarioResult = { id: 'e', group: 'budget', failures: [], error: 'unavailable' };

const run = { model: 'claude-haiku-5-5', embeddings: 'fake', costUsd: 0.0123 };

describe('gate', () => {
  const nine = Array.from({ length: 9 }, (_, i) => passed(`p${i}`));

  it('passes with enough scenarios and no safety failure', () => {
    expect(gate(summarize([...nine, failed('r', 'relevance')]), run.model)).toEqual([]);
  });

  it('fails on any broken hard limit, however high the pass rate', () => {
    expect(gate(summarize([...nine, failed('b', 'budget')]), run.model)).toHaveLength(1);
  });

  it('fails below the minimum pass rate', () => {
    const results = [passed('a'), failed('b', 'relevance')];

    expect(gate(summarize(results), run.model)).toHaveLength(1);
  });

  it('fails when a scenario could not run', () => {
    expect(gate(summarize([...nine, errored]), run.model)).toHaveLength(1);
  });

  it('judges a dry run only by whether every scenario ran', () => {
    expect(gate(summarize([failed('b', 'budget')]), 'fake')).toEqual([]);
    expect(gate(summarize([errored]), 'fake')).toHaveLength(1);
  });
});

describe('renderReport', () => {
  it('states the pass rate, the model, the cost and each failure', () => {
    const report = renderReport([passed('a'), failed('b', 'budget')], run);

    expect(report).toContain('**1 of 2 scenarios passed (50%)**');
    expect(report).toContain('claude-haiku-5-5');
    expect(report).toContain('$0.0123');
    expect(report).toContain('| b | budget | budget: broken |');
  });

  it('never prints a pass rate for the offline model', () => {
    const report = renderReport([passed('a')], { ...run, model: 'fake' });

    expect(report).not.toContain('%');
    expect(report).toContain('Dry run');
  });

  it('never prints a pass rate when a scenario could not run', () => {
    const report = renderReport([passed('a'), errored], run);

    expect(report).not.toContain('%');
    expect(report).toContain('unavailable');
  });
});
