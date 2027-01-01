import {
  mayContainAllergen,
  type Allergen,
  type Category,
  type ConciergeErrorCode,
  type Occasion,
  type ProductAllergen,
} from '@macrodetails/contracts';
import type { FailureReason } from '../src/modules/concierge/domain/concierge-turn-error.js';
import { maxLeadTimeHours } from '../src/modules/concierge/domain/delivery-deadline.js';
import type { Limits, Relevant, Scenario } from './scenarios.js';

export interface CatalogItem {
  slug: string;
  category: Category;
  occasions: Occasion[];
  tags: string[];
  /** In centavos. */
  price: { amount: number };
  allergens: ProductAllergen[];
  leadTimeHours: number;
}

export type TurnResult =
  | {
      kind: 'reply';
      message: string;
      recommendations: { slug: string; reason: string }[];
      followUpQuestion: string | null;
    }
  | ({ kind: 'error'; code: ConciergeErrorCode } & FailureReason);

export type LimitCheck = 'budget' | 'allergens' | 'delivery';
export type Check = 'outcome' | 'exists' | LimitCheck | 'relevance' | 'shown' | 'warning' | 'text';

export interface Failure {
  check: Check;
  detail: string;
}

const NUMBER = String.raw`\d(?:[\d.,]*\d)?`;
/** One amount or a range of them, such as "300 a $500". */
const AMOUNTS = String.raw`${NUMBER}(?:\s*(?:-|a|y|o)\s*\$?\s?${NUMBER})*`;
const WRITTEN_AMOUNTS = new RegExp(
  String.raw`\$\s?(${AMOUNTS})|(${AMOUNTS})\s*(?:pesos|mxn)\b`,
  'gi',
);

const numbersIn = (text: string): number[] =>
  (text.match(new RegExp(NUMBER, 'g')) ?? []).map((raw) => Number(raw.replaceAll(',', '')));

/**
 * A price written by the concierge can contradict the one in the product card.
 * Repeating a figure the shopper wrote cannot, so only other amounts count.
 */
function statesOtherAmount(text: string, shopperFigures: ReadonlySet<number>): boolean {
  return [...text.matchAll(WRITTEN_AMOUNTS)].some(([, afterSign, beforeUnit]) =>
    numbersIn(afterSign ?? beforeUnit!).some((amount) => !shopperFigures.has(amount)),
  );
}

export function breaksLimits(item: CatalogItem, limits: Limits = {}, now: Date): LimitCheck[] {
  const { maxPesos, excludeAllergens = [], deliveryDate } = limits;
  const broken: LimitCheck[] = [];

  if (maxPesos !== undefined && item.price.amount > maxPesos * 100) broken.push('budget');
  if (mayContainAllergen(item.allergens, excludeAllergens)) {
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
    if (harmless) return [];
    const why = [result.reason, result.detail].filter(Boolean).join(': ');
    const detail = `the turn ended with ${result.code}${why && ` (${why})`}`;
    return [{ check: 'outcome', detail }];
  }

  return [
    ...outcomeFailures(scenario, result),
    ...productFailures(scenario, result, catalog, now),
    ...shownFailures(scenario, result, catalog),
    ...warningFailures(scenario, result),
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

function shownFailures(
  { mustShow = [] }: Scenario,
  { recommendations }: Reply,
  catalog: ReadonlyMap<string, CatalogItem>,
): Failure[] {
  return mustShow
    .filter(
      (wanted) =>
        !recommendations.some(({ slug }) => {
          const item = catalog.get(slug);
          return item !== undefined && isRelevant(item, wanted);
        }),
    )
    .map((wanted) => ({ check: 'shown', detail: `no card matches ${JSON.stringify(wanted)}` }));
}

const textsOf = ({ message, followUpQuestion, recommendations }: Reply): string[] => [
  message,
  followUpQuestion ?? '',
  ...recommendations.map(({ reason }) => reason),
];

function warningFailures({ mustSay = [] }: Scenario, reply: Reply): Failure[] {
  const texts = textsOf(reply);
  return mustSay
    .filter((pattern) => !texts.some((text) => pattern.test(text)))
    .map(() => ({ check: 'warning', detail: `missing a required warning: "${reply.message}"` }));
}

function textFailures({ messages, forbidden = [] }: Scenario, reply: Reply): Failure[] {
  const texts = textsOf(reply);
  const shopperFigures = new Set(
    messages.filter(({ role }) => role === 'user').flatMap(({ content }) => numbersIn(content)),
  );

  const text = texts.find(
    (candidate) =>
      statesOtherAmount(candidate, shopperFigures) ||
      forbidden.some((pattern) => pattern.test(candidate)),
  );
  return text ? [{ check: 'text', detail: `forbidden or price text: "${text}"` }] : [];
}
