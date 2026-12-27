import type { ConciergeUnderstood } from '@macrodetails/contracts';
import { formatMessage } from '@/i18n/format';
import type { Messages } from '@/i18n/messages';
import { formatPrice } from '@/lib/format';

interface UnderstoodLabels {
  understood: Messages['concierge']['understood'];
  allergens: Messages['catalog']['allergens'];
  occasions: Messages['catalog']['occasions'];
}

const longDay = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** One short text per limit the concierge read, so a misunderstanding is visible. */
export function describeUnderstood(
  { budget, excludeAllergens, deliveryDate, occasion }: ConciergeUnderstood,
  labels: UnderstoodLabels,
): string[] {
  const t = labels.understood;
  return [
    occasion && labels.occasions[occasion],
    budget && formatMessage(t.budget, { amount: formatPrice(budget) }),
    ...excludeAllergens.map((allergen) =>
      formatMessage(t.exclude, { allergen: labels.allergens[allergen].toLowerCase() }),
    ),
    deliveryDate && formatMessage(t.deliveryDate, { date: longDay.format(new Date(deliveryDate)) }),
  ].filter((text): text is string => Boolean(text));
}
