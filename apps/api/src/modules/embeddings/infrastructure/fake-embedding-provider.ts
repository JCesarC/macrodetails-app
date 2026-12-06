import { createHash } from 'node:crypto';
import { EmbeddingProvider } from '../domain/embedding-provider.js';

/**
 * Offline, deterministic embeddings for tests and CI: each word is hashed
 * into one dimension (feature hashing) and the vector is normalized to unit
 * length. Texts that share words end up close, which is enough to exercise
 * vector search without calling a paid API.
 */
export class FakeEmbeddingProvider extends EmbeddingProvider {
  readonly model = 'fake-hashing-v1';

  constructor(readonly dimensions: number) {
    super();
  }

  embed(texts: readonly string[]): Promise<number[][]> {
    return Promise.resolve(texts.map((text) => this.embedOne(text)));
  }

  private embedOne(text: string): number[] {
    const vector = Array.from({ length: this.dimensions }, () => 0);
    for (const word of words(text)) {
      vector[bucketOf(word, this.dimensions)]! += 1;
    }
    const norm = Math.hypot(...vector);
    if (norm === 0) {
      vector[0] = 1;
      return vector;
    }
    return vector.map((value) => value / norm);
  }
}

function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);
}

function bucketOf(word: string, dimensions: number): number {
  return createHash('sha256').update(word).digest().readUInt32BE(0) % dimensions;
}
