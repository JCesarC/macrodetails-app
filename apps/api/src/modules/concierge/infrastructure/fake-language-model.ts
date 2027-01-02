import { z } from 'zod';
import {
  LanguageModel,
  type ConversationStart,
  type ModelConversation,
  type ModelStep,
  type ModelUsage,
  type ToolResult,
} from '../domain/language-model.js';

const MAX_GIFTS = 3;

const FoundProductsSchema = z.object({ products: z.array(z.object({ slug: z.string() })) });

/**
 * Offline model for e2e tests, CI and working on the web without spending.
 * It searches the catalog with the last message of the shopper and
 * recommends the first results. It understands no limits.
 */
export class FakeLanguageModel extends LanguageModel {
  readonly model = 'fake';

  startConversation({ messages }: ConversationStart): ModelConversation {
    return new FakeConversation(messages.at(-1)?.content ?? '');
  }
}

class FakeConversation implements ModelConversation {
  private calls = 0;

  constructor(private readonly query: string) {}

  get usage(): ModelUsage {
    return {
      calls: this.calls,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
  }

  async next(results: readonly ToolResult[]): Promise<ModelStep> {
    this.calls += 1;
    return this.calls === 1 ? this.search() : recommend(results);
  }

  requestRevision(): void {}

  private search(): ModelStep {
    const input = {
      query: this.query.slice(0, 200),
      category: null,
      occasion: null,
      maxPricePesos: null,
      excludeAllergens: [],
      deliveryDate: null,
    };
    return { kind: 'tool-calls', calls: [{ id: 'fake-call', name: 'search_catalog', input }] };
  }
}

function recommend(results: readonly ToolResult[]): ModelStep {
  const slugs = results
    .filter((result) => !result.isError)
    .flatMap((result) => FoundProductsSchema.parse(JSON.parse(result.content)).products)
    .slice(0, MAX_GIFTS)
    .map((product) => product.slug);

  return {
    kind: 'reply',
    draft: {
      message: slugs.length > 0 ? 'Encontré estas opciones.' : 'No encontré opciones.',
      recommendations: slugs.map((slug) => ({ slug, reason: 'Coincide con tu búsqueda.' })),
      understood: { budgetPesos: null, excludeAllergens: [], deliveryDate: null, occasion: null },
      addsToEarlierGift: false,
      followUpQuestion: null,
    },
  };
}
