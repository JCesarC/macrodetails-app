import { describe, expect, it } from 'vitest';
import { evalEnvironment } from './environment.js';

const base = {
  MONGODB_URI: 'mongodb://localhost:27017/macrodetails?directConnection=true',
  ANTHROPIC_API_KEY: 'key',
};

describe('evalEnvironment', () => {
  it('uses a database of its own, because the run wipes it', () => {
    expect(evalEnvironment(base).MONGODB_URI).toBe(
      'mongodb://localhost:27017/macrodetails-evals?directConnection=true',
    );
  });

  it.each([
    'mongodb+srv://user:password@cluster.mongodb.net/macrodetails',
    'mongodb://db.example.com:27017/macrodetails',
  ])('refuses a database that is not local: %s', (uri) => {
    expect(() => evalEnvironment({ ...base, MONGODB_URI: uri })).toThrow('local');
  });

  it('refuses to run the real model without a key', () => {
    expect(() => evalEnvironment({ ...base, ANTHROPIC_API_KEY: '' })).toThrow('ANTHROPIC_API_KEY');
  });

  it('runs offline with the fake model, without a key', () => {
    const env = evalEnvironment({ ...base, ANTHROPIC_API_KEY: '', CONCIERGE_PROVIDER: 'fake' });

    expect(env.CONCIERGE_PROVIDER).toBe('fake');
  });

  it('embeds with Voyage only when there is a key', () => {
    expect(evalEnvironment(base).EMBEDDINGS_PROVIDER).toBe('fake');
    expect(evalEnvironment({ ...base, VOYAGE_API_KEY: 'key' }).EMBEDDINGS_PROVIDER).toBe('voyage');
  });

  it('caps what one run can spend', () => {
    expect(evalEnvironment(base).CONCIERGE_DAILY_BUDGET_USD).toBe('0.5');
    expect(evalEnvironment({ ...base, EVALS_BUDGET_USD: '0.1' }).CONCIERGE_DAILY_BUDGET_USD).toBe(
      '0.1',
    );
  });
});
