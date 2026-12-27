import type { Product } from '@macrodetails/contracts';
import { centavosToPesos } from '../../domain/pesos.js';

/** What the model reads about a product: no ids or photos, and the price in pesos. */
export function toProductView(product: Product) {
  return {
    slug: product.slug,
    name: product.name,
    description: product.description,
    category: product.category,
    occasions: product.occasions,
    vendor: product.vendor.name,
    pricePesos: centavosToPesos(product.price.amount),
    allergens: product.allergens,
    leadTimeHours: product.leadTimeHours,
  };
}

export function toOptionViews(product: Product) {
  return product.options.map((option) =>
    option.type === 'text'
      ? { label: option.label, required: option.required, maxLength: option.maxLength }
      : {
          label: option.label,
          required: option.required,
          choices: option.choices.map((choice) => ({
            label: choice.label,
            extraPesos: centavosToPesos(choice.priceDelta),
          })),
        },
  );
}
