import type { ModelUsage } from '../domain/language-model.js';

/** US dollars per million tokens. */
interface ModelPrice {
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
}

/**
 * Anthropic prices as of December 2026. Haiku 5.5 costs more for prompts
 * over 100K tokens, which a turn cannot reach with its limits on messages,
 * steps and search results.
 */
const PRICES: Record<string, ModelPrice> = {
  'claude-haiku-5-5': { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 },
  'claude-sonnet-5-6': { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
  'claude-opus-5-6': { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
};

const TOKENS_PER_MILLION = 1_000_000;

/** Returns null for a model without a known price, so an unknown cost never looks like zero. */
export function costUsd(model: string, usage: Omit<ModelUsage, 'costUsd'>): number | null {
  const price = PRICES[model];
  if (!price) return null;
  return (
    (usage.inputTokens * price.input +
      usage.cacheWriteTokens * price.cacheWrite +
      usage.cacheReadTokens * price.cacheRead +
      usage.outputTokens * price.output) /
    TOKENS_PER_MILLION
  );
}
