'use client';

import { useState, type FormEvent } from 'react';
import { CircleCheck, ShoppingBag } from 'lucide-react';
import {
  calculateUnitPrice,
  validateSelections,
  type Money,
  type ProductOption,
  type SelectionIssue,
} from '@macrodetails/contracts';
import { Button } from '@/components/ui/button';
import { formatMessage } from '@/i18n/format';
import { initialSelections } from '@/lib/catalog/product-options';
import { formatPrice } from '@/lib/format';
import { SelectOptionField, type SelectOptionFieldLabels } from './select-option-field';
import { TextOptionField, type TextOptionFieldLabels } from './text-option-field';

export interface ProductOptionsFormLabels extends SelectOptionFieldLabels, TextOptionFieldLabels {
  title: string;
  total: string;
  addToCart: string;
  cartComingSoon: string;
  issues: Record<SelectionIssue['reason'], string>;
}

interface ProductOptionsFormProps {
  options: ProductOption[];
  basePrice: Money;
  labels: ProductOptionsFormLabels;
}

export function ProductOptionsForm({ options, basePrice, labels }: ProductOptionsFormProps) {
  const [selections, setSelections] = useState(() => initialSelections(options));
  const [issues, setIssues] = useState<SelectionIssue[] | null>(null);
  const [added, setAdded] = useState(false);
  const total = calculateUnitPrice(basePrice, options, selections);

  function change(key: string, value: string) {
    const next = { ...selections, [key]: value };
    setSelections(next);
    setAdded(false);
    if (issues) setIssues(validateSelections(options, next));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateSelections(options, selections);
    setIssues(found);
    setAdded(found.length === 0);
    if (found[0]) focusOption(found[0].key);
  }

  function errorFor(option: ProductOption): string | undefined {
    const issue = issues?.find(({ key }) => key === option.key);
    if (!issue) return undefined;
    const max = option.type === 'text' ? option.maxLength : 0;
    return formatMessage(labels.issues[issue.reason], { max });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-5 rounded-2xl border bg-card p-4 sm:p-5"
    >
      {options.length > 0 && (
        <>
          <h2 className="font-heading text-lg font-semibold">{labels.title}</h2>
          {options.map((option) =>
            option.type === 'select' ? (
              <SelectOptionField
                key={option.key}
                option={option}
                value={selections[option.key]}
                error={errorFor(option)}
                labels={labels}
                onChange={(value) => change(option.key, value)}
              />
            ) : (
              <TextOptionField
                key={option.key}
                option={option}
                value={selections[option.key] ?? ''}
                error={errorFor(option)}
                labels={labels}
                onChange={(value) => change(option.key, value)}
              />
            ),
          )}
        </>
      )}

      <div className="flex items-center justify-between gap-4 border-t pt-4">
        <span className="text-sm text-muted-foreground">{labels.total}</span>
        <output aria-live="polite" className="text-2xl font-semibold tabular-nums">
          {formatPrice(total)}
        </output>
      </div>

      <Button type="submit" size="lg" className="w-full">
        <ShoppingBag aria-hidden />
        {labels.addToCart}
      </Button>

      {added && (
        <p role="status" className="flex items-start gap-2 rounded-lg bg-primary/5 p-3 text-sm">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          {labels.cartComingSoon}
        </p>
      )}
    </form>
  );
}

function focusOption(key: string) {
  const field = document.getElementById(`option-${key}`);
  const firstRadio = document.querySelector<HTMLElement>(`[id^="option-${key}-"][role="radio"]`);
  (field ?? firstRadio)?.focus();
}
