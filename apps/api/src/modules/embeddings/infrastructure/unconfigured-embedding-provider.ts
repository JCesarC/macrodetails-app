import { EmbeddingProvider, EmbeddingsNotConfiguredError } from '../domain/embedding-provider.js';

/**
 * Used when VOYAGE_API_KEY is not set, so the API still boots without it
 * (local dev, production before the key exists). Embedding anything fails loudly.
 */
export class UnconfiguredEmbeddingProvider extends EmbeddingProvider {
  constructor(
    readonly model: string,
    readonly dimensions: number,
  ) {
    super();
  }

  embed(): Promise<never> {
    return Promise.reject(new EmbeddingsNotConfiguredError());
  }
}
