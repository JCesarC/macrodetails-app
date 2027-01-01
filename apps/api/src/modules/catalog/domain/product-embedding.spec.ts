import { describe, expect, it } from 'vitest';
import {
  embeddingFingerprint,
  productEmbeddingText,
  type EmbeddableProductContent,
} from './product-embedding.js';

const cake: EmbeddableProductContent = {
  name: 'Pastel de chocolate',
  description: '  Bizcocho húmedo con ganache.  ',
  category: 'desserts',
  occasions: ['birthday', 'mothers-day'],
  tags: ['chocolate', 'pastel'],
  allergens: ['gluten', 'dairy'],
};

describe('productEmbeddingText', () => {
  it('describes the product in the words a customer would use', () => {
    expect(productEmbeddingText(cake)).toBe(
      [
        'Pastel de chocolate',
        'Categoría: Postres',
        'Ocasiones: cumpleaños, Día de las Madres',
        'Etiquetas: chocolate, pastel',
        'Bizcocho húmedo con ganache.',
        'Contiene: gluten, lácteos',
      ].join('\n'),
    );
  });

  it('never says a product contains unconfirmed allergens', () => {
    const text = productEmbeddingText({ ...cake, allergens: ['unconfirmed'] });

    expect(text).not.toContain('Contiene');
  });

  it('leaves out empty sections', () => {
    const text = productEmbeddingText({
      ...cake,
      description: '',
      occasions: [],
      tags: [],
      allergens: [],
    });

    expect(text).toBe('Pastel de chocolate\nCategoría: Postres');
  });
});

describe('embeddingFingerprint', () => {
  const text = productEmbeddingText(cake);

  it('is stable for the same text, model and size', () => {
    expect(embeddingFingerprint(text, 'voyage-4', 1024)).toBe(
      embeddingFingerprint(text, 'voyage-4', 1024),
    );
  });

  it.each([
    ['the text', `${text}!`, 'voyage-4', 1024],
    ['the model', text, 'voyage-4-large', 1024],
    ['the vector size', text, 'voyage-4', 512],
  ])('changes when %s changes', (_, otherText, model, dimensions) => {
    expect(embeddingFingerprint(otherText, model, dimensions)).not.toBe(
      embeddingFingerprint(text, 'voyage-4', 1024),
    );
  });
});
