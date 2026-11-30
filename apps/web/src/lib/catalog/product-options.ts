import type { ProductOption } from '@macrodetails/contracts';

/**
 * Starting selections for the product options form.
 * Each required select starts on its first choice, which the catalog uses as the base
 * product, so the form opens valid and its total matches the advertised price.
 * Optional selects and text options start empty.
 * @param options The product's options.
 * @returns Selections keyed by option key.
 */
export function initialSelections(options: readonly ProductOption[]): Record<string, string> {
  return Object.fromEntries(
    options.flatMap((option) =>
      option.type === 'select' && option.required ? [[option.key, option.choices[0]!.value]] : [],
    ),
  );
}
