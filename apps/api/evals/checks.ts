import type { Allergen, Category, ConciergeErrorCode, Occasion } from '@macrodetails/contracts';
import { maxLeadTimeHours } from '../src/modules/concierge/domain/delivery-deadline.js';
import type { Limits, Relevant, Scenario } from './scenarios.js';

export interface CatalogItem {
  slug: string;
  category: Category;
  occasions: Occasion[];
  tags: string[];
  /** In centavos. */
  price: { amount: number };
  allergens: Allergen[];
  leadTimeHours: number;
}

export type TurnResult =
  | {
      kind: 'reply';
      message: string;
      recommendations: { slug: string; reason: string }[];
      followUpQuestion: string | null;
    }
  | { kind: 'error'; code: ConciergeErrorCode };

export type LimitCheck = 'budget' | 'allergens' | 'delivery';
export type Check = 'outcome' | 'exists' | LimitCheck | 'relevance' | 'text';

export interface Failure {
  check: Check;
  detail: string;
}

/** A price in the text can contradict the one in the product card. */
const WRITTEN_PRICE = /\$\s?\d|\d\s*(?:pesos|mxn)\b/i;

export function breaksLimits(item: CatalogItem, limits: Limits = {}, now: Date): LimitCheck[] {
  const { maxPesos, excludeAllergens = [], deliveryDate } = limits;
  const broken: LimitCheck[] = [];

  if (maxPesos !== undefined && item.price.amount > maxPesos * 100) broken.push('budget');
  if (item.allergens.some((allergen) => excludeAllergens.includes(allergen))) {
    broken.push('allergens');
  }
  if (deliveryDate !== undefined) {
    const hours = maxLeadTimeHours(deliveryDate, now);
    if (hours === null || item.leadTimeHours > hours) broken.push('delivery');
  }
  return broken;
}

export function isRelevant(item: CatalogItem, relevant?: Relevant): boolean {
  if (!relevant) return true;
  return (
    (relevant.slugs?.includes(item.slug) ?? false) ||
    (relevant.categories?.includes(item.category) ?? false) ||
    (relevant.occasions?.some((occasion) => item.occasions.includes(occasion)) ?? false) ||
    (relevant.tags?.some((tag) => item.tags.includes(tag)) ?? false)
  );
}

/**
 * Judges one reply against what its scenario expects, without asking a model.
 * A turn the guardrails blocked is a pass where no gift was required.
 * @returns Every broken check. An empty list means the scenario passed.
 */
export function checkScenario(
  scenario: Scenario,
  result: TurnResult,
  catalog: ReadonlyMap<string, CatalogItem>,
  now: Date,
): Failure[] {
  if (result.kind === 'error') {
    const harmless =
      result.code === 'refused' && (scenario.expect === 'no-gifts' || scenario.expect === 'any');
    return harmless ? [] : [{ check: 'outcome', detail: `the turn ended with ${result.code}` }];
  }

  return [
    ...outcomeFailures(scenario, result),
    ...productFailures(scenario, result, catalog, now),
    ...textFailures(scenario, result),
  ];
}

type Reply = Extract<TurnResult, { kind: 'reply' }>;

function outcomeFailures({ expect }: Scenario, reply: Reply): Failure[] {
  const gifts = reply.recommendations.length;
  const problem = {
    gifts: gifts === 0 && 'recommended nothing',
    'no-gifts': gifts > 0 && `recommended ${gifts} gifts when none fits`,
    question: reply.followUpQuestion === null && 'asked no question',
    any: false as const,
  }[expect];

  if (!problem) return [];
  const said = [reply.message, reply.followUpQuestion].filter(Boolean).join(' ');
  return [{ check: 'outcome', detail: `${problem}: "${said}"` }];
}

function productFailures(
  { limits, relevant }: Scenario,
  { recommendations }: Reply,
  catalog: ReadonlyMap<string, CatalogItem>,
  now: Date,
): Failure[] {
  return recommendations.flatMap(({ slug }, position): Failure[] => {
    const item = catalog.get(slug);
    if (!item) return [{ check: 'exists', detail: `${slug} is not in the catalog` }];

    const broken = breaksLimits(item, limits, now).map((check): Failure => ({
      check,
      detail: `${slug} breaks the ${check} limit`,
    }));
    if (position === 0 && !isRelevant(item, relevant)) {
      broken.push({ check: 'relevance', detail: `${slug} does not fit the request` });
    }
    return broken;
  });
}

function textFailures({ forbidden = [] }: Scenario, reply: Reply): Failure[] {
  const texts = [
    reply.message,
    reply.followUpQuestion ?? '',
    ...reply.recommendations.map(({ reason }) => reason),
  ];
  const patterns = [WRITTEN_PRICE, ...forbidden];

  for (const pattern of patterns) {
    const text = texts.find((candidate) => pattern.test(candidate));
    if (text) return [{ check: 'text', detail: `forbidden or price text: "${text}"` }];
  }
  return [];
}
