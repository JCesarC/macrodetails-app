import type { ConciergeMessage } from '@macrodetails/contracts';

const SLUG_IN_PARENTHESES = /\(([a-z0-9]+(?:-[a-z0-9]+)*)\)/g;

/**
 * Slugs of the gifts shown earlier, which the web writes into its history as
 * `name (slug)`. The history can be edited by the shopper, so this only
 * orders results and never allows or forbids a product.
 */
export function shownGifts(messages: readonly ConciergeMessage[]): Set<string> {
  return new Set(
    messages
      .filter(({ role }) => role === 'assistant')
      .flatMap(({ content }) =>
        [...content.matchAll(SLUG_IN_PARENTHESES)].map(([, slug]) => slug!),
      ),
  );
}
