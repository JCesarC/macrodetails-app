import { describe, expect, it } from 'vitest';
import { FakeEmbeddingProvider } from './fake-embedding-provider.js';

const provider = new FakeEmbeddingProvider(64);

function cosine(a: number[], b: number[]): number {
  return a.reduce((sum, value, i) => sum + value * b[i]!, 0);
}

describe('FakeEmbeddingProvider', () => {
  it('returns unit vectors of the configured size', async () => {
    const [vector] = await provider.embed(['Ramo de rosas rojas']);

    expect(vector).toHaveLength(64);
    expect(Math.hypot(...vector!)).toBeCloseTo(1);
  });

  it('is deterministic and ignores accents and case', async () => {
    const [a, b] = await provider.embed(['Pastel de Chocolate', 'pastel de chocolaté']);

    expect(a).toEqual(b);
  });

  it('places texts that share words closer than unrelated texts', async () => {
    const [query, related, unrelated] = await provider.embed([
      'rosas rojas',
      'Ramo de rosas rojas para aniversario',
      'Taza personalizada con nombre',
    ]);

    expect(cosine(query!, related!)).toBeGreaterThan(cosine(query!, unrelated!));
  });

  it('never returns a zero vector', async () => {
    const [vector] = await provider.embed(['']);

    expect(Math.hypot(...vector!)).toBeCloseTo(1);
  });
});
