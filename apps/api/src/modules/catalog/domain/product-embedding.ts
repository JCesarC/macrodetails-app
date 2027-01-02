import { createHash } from 'node:crypto';
import {
  UNCONFIRMED_ALLERGENS,
  type Allergen,
  type ProductAllergen,
  type Category,
  type Occasion,
} from '@macrodetails/contracts';

/** The product fields that describe what a gift is, which is what search should match. */
export interface EmbeddableProductContent {
  name: string;
  description: string;
  category: Category;
  occasions: readonly Occasion[];
  tags: readonly string[];
  allergens: readonly ProductAllergen[];
}

const CATEGORY_NAMES: Record<Category, string> = {
  flowers: 'Flores',
  desserts: 'Postres',
  chocolates: 'Chocolates',
  'gift-boxes': 'Cajas de regalo',
  balloons: 'Globos',
  personalized: 'Regalos personalizados',
};

const OCCASION_NAMES: Record<Occasion, string> = {
  birthday: 'cumpleaños',
  anniversary: 'aniversario',
  valentines: 'San Valentín',
  'mothers-day': 'Día de las Madres',
  graduation: 'graduación',
  congratulations: 'felicitaciones',
  'thank-you': 'agradecimiento',
  'get-well': 'recuperación',
  'just-because': 'sin motivo especial',
};

const ALLERGEN_NAMES: Record<Allergen, string> = {
  gluten: 'gluten',
  dairy: 'lácteos',
  eggs: 'huevo',
  nuts: 'nueces',
  peanuts: 'cacahuate',
  soy: 'soya',
  pollen: 'polen',
};

/**
 * The Spanish text a product is embedded from. Enum codes become the words
 * a customer would use ("Día de las Madres", not "mothers-day"). Price,
 * vendor and lead time are left out on purpose: they are exact filters,
 * not meaning, and changing them should not force a re-embed.
 */
export function productEmbeddingText(product: EmbeddableProductContent): string {
  const declared = product.allergens.filter((a) => a !== UNCONFIRMED_ALLERGENS);
  const lines = [
    product.name,
    `Categoría: ${CATEGORY_NAMES[product.category]}`,
    product.occasions.length > 0 &&
      `Ocasiones: ${product.occasions.map((o) => OCCASION_NAMES[o]).join(', ')}`,
    product.tags.length > 0 && `Etiquetas: ${product.tags.join(', ')}`,
    product.description.trim(),
    declared.length > 0 && `Contiene: ${declared.map((a) => ALLERGEN_NAMES[a]).join(', ')}`,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Identifies the vector a text produces with a given model. When neither
 * the text nor the model changed, the stored embedding is still valid and
 * the product is skipped instead of paying for the same vector again.
 */
export function embeddingFingerprint(text: string, model: string, dimensions: number): string {
  return createHash('sha256').update(`${model}\n${dimensions}\n${text}`).digest('hex');
}
