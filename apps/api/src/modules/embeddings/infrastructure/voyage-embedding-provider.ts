import { z } from 'zod';
import {
  EmbeddingProvider,
  EmbeddingRequestError,
  type EmbeddingPurpose,
} from '../domain/embedding-provider.js';

const EmbeddingsResponseSchema = z.object({
  data: z.array(z.object({ index: z.number().int(), embedding: z.array(z.number()) })),
});

const MAX_TEXTS_PER_REQUEST = 128;
const MAX_ATTEMPTS = 4;
const BASE_RETRY_DELAY_MS = 1_000;

export interface VoyageEmbeddingProviderOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
  dimensions: number;
  fetch?: typeof globalThis.fetch;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Voyage AI embeddings through the Atlas Embedding API (`POST /embeddings`).
 * Splits large inputs into several requests and retries rate limits (429)
 * and server errors with backoff, honoring `Retry-After`.
 */
export class VoyageEmbeddingProvider extends EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;
  private readonly fetch: typeof globalThis.fetch;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly options: VoyageEmbeddingProviderOptions) {
    super();
    this.model = options.model;
    this.dimensions = options.dimensions;
    this.fetch = options.fetch ?? globalThis.fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async embed(texts: readonly string[], purpose: EmbeddingPurpose): Promise<number[][]> {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += MAX_TEXTS_PER_REQUEST) {
      const batch = texts.slice(start, start + MAX_TEXTS_PER_REQUEST);
      vectors.push(...(await this.embedBatch(batch, purpose)));
    }
    return vectors;
  }

  private async embedBatch(texts: readonly string[], purpose: EmbeddingPurpose) {
    const response = await this.postWithRetries({
      input: texts,
      model: this.model,
      input_type: purpose,
      output_dimension: this.dimensions,
    });
    const { data } = EmbeddingsResponseSchema.parse(await response.json());

    const vectors = [...data].sort((a, b) => a.index - b.index).map((item) => item.embedding);
    if (vectors.length !== texts.length) {
      throw new EmbeddingRequestError(
        `Voyage returned ${vectors.length} embeddings for ${texts.length} texts`,
      );
    }
    const wrongSize = vectors.find((vector) => vector.length !== this.dimensions);
    if (wrongSize) {
      throw new EmbeddingRequestError(
        `Voyage returned ${wrongSize.length} dimensions, expected ${this.dimensions}`,
      );
    }
    return vectors;
  }

  private async postWithRetries(body: object): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      const response = await this.fetch(`${this.options.baseUrl.replace(/\/$/, '')}/embeddings`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      if (response.ok) return response;

      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === MAX_ATTEMPTS) throw await toRequestError(response);
      await this.sleep(retryDelayMs(response, attempt));
    }
  }
}

function retryDelayMs(response: Response, attempt: number): number {
  const retryAfterSeconds = Number(response.headers.get('retry-after'));
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) return retryAfterSeconds * 1000;
  return BASE_RETRY_DELAY_MS * 2 ** (attempt - 1);
}

async function toRequestError(response: Response): Promise<EmbeddingRequestError> {
  const detail = (await response.text().catch(() => '')).slice(0, 300);
  const hint =
    response.status === 401
      ? ' Check VOYAGE_API_KEY and that the key has no geography or cloud scope.'
      : response.status === 429
        ? ' The Atlas organization may still be on the free trial (3 requests per minute): add a payment method.'
        : '';
  return new EmbeddingRequestError(
    `Voyage embeddings request failed with ${response.status}.${hint} ${detail}`.trim(),
    response.status,
  );
}
