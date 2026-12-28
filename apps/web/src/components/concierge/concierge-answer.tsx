import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { ProductCardView } from '@/components/catalog/product-card-view';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Messages } from '@/i18n/messages';
import type { ConciergeFailure, ConciergeOutcome } from '@/lib/concierge/ask';
import { describeUnderstood } from '@/lib/concierge/understood';

export interface ConciergeLabels {
  concierge: Messages['concierge'];
  product: Messages['catalog']['product'];
  allergens: Messages['catalog']['allergens'];
  occasions: Messages['catalog']['occasions'];
}

/** Failures that sending the same message again cannot fix. */
const FINAL_FAILURES: readonly ConciergeFailure[] = [
  'off',
  'rate-limited',
  'daily-limit',
  'refused',
];

interface ConciergeAnswerProps {
  outcome: ConciergeOutcome;
  labels: ConciergeLabels;
  /** Only the last turn can be asked again. */
  onRetry?: () => void;
}

export function ConciergeAnswer({ outcome, labels, onRetry }: ConciergeAnswerProps) {
  const t = labels.concierge;

  if (outcome.kind === 'error') {
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border bg-muted/50 p-4">
        <p>{t.errors[outcome.code]}</p>
        <div className="flex flex-wrap gap-2">
          {onRetry && !FINAL_FAILURES.includes(outcome.code) && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcw aria-hidden />
              {t.retry}
            </Button>
          )}
          <Button variant="outline" size="sm" asChild>
            <Link href="/products">{t.browseCatalog}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const { message, recommendations, understood, followUpQuestion } = outcome.reply;
  const limits = describeUnderstood(understood, {
    understood: t.understood,
    allergens: labels.allergens,
    occasions: labels.occasions,
  });

  return (
    <>
      <p className="break-words whitespace-pre-wrap">{message}</p>
      {limits.length > 0 && (
        <ul aria-label={t.understood.label} className="flex flex-wrap gap-2">
          {limits.map((limit) => (
            <li key={limit}>
              <Badge variant="secondary">{limit}</Badge>
            </li>
          ))}
        </ul>
      )}
      {recommendations.length > 0 && (
        <ul className="grid grid-cols-2 gap-3">
          {recommendations.map(({ product, reason }) => (
            <li key={product.id} className="flex flex-col gap-2">
              <div className="flex flex-1">
                <ProductCardView product={product} labels={labels.product} />
              </div>
              <p className="text-sm text-muted-foreground">
                <span className="sr-only">{t.whyThisGift}: </span>
                {reason}
              </p>
            </li>
          ))}
        </ul>
      )}
      {followUpQuestion && <p className="font-medium">{followUpQuestion}</p>}
    </>
  );
}
