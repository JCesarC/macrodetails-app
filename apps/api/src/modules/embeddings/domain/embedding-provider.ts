/**
 * What a text is embedded for. Retrieval models encode a short search query
 * and a long catalog entry differently, so callers must say which one it is.
 */
export type EmbeddingPurpose = 'document' | 'query';

/** Port: turns texts into vectors that are close when their meanings are close. */
export abstract class EmbeddingProvider {
  /** Model name, stored next to each vector so a model change forces a re-embed. */
  abstract readonly model: string;
  abstract readonly dimensions: number;

  /** Returns one vector per text, in the same order as `texts`. */
  abstract embed(texts: readonly string[], purpose: EmbeddingPurpose): Promise<number[][]>;
}

export class EmbeddingsNotConfiguredError extends Error {
  constructor() {
    super('Embeddings are not configured: set VOYAGE_API_KEY, or EMBEDDINGS_PROVIDER=fake');
    this.name = 'EmbeddingsNotConfiguredError';
  }
}

export class EmbeddingRequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'EmbeddingRequestError';
  }
}
