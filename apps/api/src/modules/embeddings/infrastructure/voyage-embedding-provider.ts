import { z } from 'zod';
import {
  EmbeddingProvider,
  EmbeddingRequestError,
  type EmbeddingPurpose,
} from '../domain/embedding-provider.js';
import { nextRetryDelayMs, RETRY_POLICIES, type RetryPolicy } from './retry-policy.js';

const EmbeddingsResponseSchema = z.object({
  data: z.array(z.object({ index: z.number().int(), embedding: z.array(z.number()) })),
});

const MAX_TEXTS_PER_REQUEST = 128;

export interface VoyageEmbeddingProviderOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
  dimensions: number;
  fetch?: typeof globalThis.fetch;
  sleep?: (ms: number) => Promise<void>;
  retryPolicies?: Record<EmbeddingPurpose, RetryPolicy>;
}

/**
 * Voyage AI embeddings through the Atlas Embedding API (`POST /embeddings`).
 * Splits large inputs into several requests. What happens when a request
 * fails depends on its purpose: see `RETRY_POLICIES`.
 */
export class VoyageEmbeddingProvider extends EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;
  private readonly fetch: typeof globalThis.fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly retryPolicies: Record<EmbeddingPurpose, RetryPolicy>;

  constructor(private readonly options: VoyageEmbeddingProviderOptions) {
    super();
    this.model = options.model;
    this.dimensions = options.dimensions;
    this.fetch = options.fetch ?? globalThis.fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.retryPolicies = options.retryPolicies ?? RETRY_POLICIES;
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
    const { data } = await this.requestEmbeddings(
      {
        input: texts,
        model: this.model,
        input_type: purpose,
        output_dimension: this.dimensions,
      },
      this.retryPolicies[purpose],
    );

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

  private async requestEmbeddings(body: object, policy: RetryPolicy) {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await this.post(body, policy.timeoutMs);
        if (response.ok) return EmbeddingsResponseSchema.parse(await response.json());

        const delayMs = nextRetryDelayMs(policy, {
          attempt,
          status: response.status,
          retryAfterMs: retryAfterMs(response),
        });
        if (delayMs === undefined) throw await toRequestError(response);
        await this.sleep(delayMs);
      } catch (error) {
        if (!isTimeout(error)) throw error;
        throw new EmbeddingRequestError(
          `Voyage did not answer within ${policy.timeoutMs} ms`,
          undefined,
          { cause: error },
        );
      }
    }
  }

  private post(body: object, timeoutMs?: number): Promise<Response> {
    return this.fetch(`${this.options.baseUrl.replace(/\/$/, '')}/embeddings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs),
    });
  }
}

function retryAfterMs(response: Response): number | undefined {
  const seconds = Number(response.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1_000 : undefined;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError';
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
