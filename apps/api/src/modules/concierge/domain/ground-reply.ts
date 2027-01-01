import { mayContainAllergen, type Allergen, type Product } from '@macrodetails/contracts';

/** A gift as the model proposed it. */
export interface DraftRecommendation {
  slug: string;
  reason: string;
}

/** Hard limits of the shopper. A limit that was not stated is absent. */
export interface GiftLimits {
  /** Highest price in centavos. A product at exactly this price is within budget. */
  maxPrice?: number;
  excludeAllergens: readonly Allergen[];
  /** A product that needs exactly this many hours still arrives on time. */
  maxLeadTimeHours?: number;
}

export type Violation = 'unknown-product' | 'over-budget' | 'contains-allergen' | 'too-late';

export interface GroundingResult {
  accepted: { product: Product; reason: string }[];
  rejected: { slug: string; violations: Violation[] }[];
}

/**
 * Splits the recommendations of the model into the ones that can be shown
 * and the ones that break a rule. Searching already filters by the same
 * limits, but the model can still invent a slug, or recommend a product it
 * found in a search without the filter. Every broken rule is reported, in
 * the order of `Violation`. A repeated slug is reviewed once, the first time.
 * @param draft Recommendations of the model, best first.
 * @param seen Every product the tools returned during the turn, by slug.
 * @param limits Limits the products must respect.
 */
export function groundReply(
  draft: readonly DraftRecommendation[],
  seen: ReadonlyMap<string, Product>,
  limits: GiftLimits,
): GroundingResult {
  const result: GroundingResult = { accepted: [], rejected: [] };
  const reviewed = new Set<string>();

  for (const { slug, reason } of draft) {
    if (reviewed.has(slug)) continue;
    reviewed.add(slug);

    const product = seen.get(slug);
    if (!product) {
      result.rejected.push({ slug, violations: ['unknown-product'] });
      continue;
    }

    const violations = violationsOf(product, limits);
    if (violations.length > 0) result.rejected.push({ slug, violations });
    else result.accepted.push({ product, reason });
  }

  return result;
}

function violationsOf(product: Product, limits: GiftLimits): Violation[] {
  const { maxPrice, excludeAllergens, maxLeadTimeHours } = limits;
  const violations: Violation[] = [];

  if (maxPrice !== undefined && product.price.amount > maxPrice) violations.push('over-budget');
  if (mayContainAllergen(product.allergens, excludeAllergens)) {
    violations.push('contains-allergen');
  }
  if (maxLeadTimeHours !== undefined && product.leadTimeHours > maxLeadTimeHours) {
    violations.push('too-late');
  }
  return violations;
}
