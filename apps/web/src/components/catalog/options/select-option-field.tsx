'use client';

import type { ProductOption } from '@macrodetails/contracts';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatMessage } from '@/i18n/format';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';

const MAX_RADIO_CHOICES = 3;

type SelectOption = Extract<ProductOption, { type: 'select' }>;

export interface SelectOptionFieldLabels {
  optional: string;
  choose: string;
  priceDelta: string;
}

interface SelectOptionFieldProps {
  option: SelectOption;
  value: string | undefined;
  error: string | undefined;
  labels: SelectOptionFieldLabels;
  onChange: (value: string) => void;
}

export function SelectOptionField({
  option,
  value,
  error,
  labels,
  onChange,
}: SelectOptionFieldProps) {
  const id = `option-${option.key}`;
  const errorId = `${id}-error`;
  const deltaLabel = (priceDelta: number) =>
    priceDelta > 0
      ? formatMessage(labels.priceDelta, {
          price: formatPrice({ amount: priceDelta, currency: 'MXN' }),
        })
      : null;

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? errorId : undefined}>
      <legend id={`${id}-label`} className="mb-2 text-sm font-medium">
        {option.label}
        {!option.required && (
          <span className="font-normal text-muted-foreground"> {labels.optional}</span>
        )}
      </legend>

      {option.choices.length <= MAX_RADIO_CHOICES ? (
        <RadioGroup
          value={value ?? ''}
          onValueChange={onChange}
          aria-labelledby={`${id}-label`}
          aria-invalid={error ? true : undefined}
          className="gap-2"
        >
          {option.choices.map((choice) => {
            const choiceId = `${id}-${choice.value}`;
            return (
              <Label
                key={choice.value}
                htmlFor={choiceId}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 font-normal transition-colors hover:bg-muted/50',
                  value === choice.value && 'border-primary bg-primary/5',
                )}
              >
                <RadioGroupItem id={choiceId} value={choice.value} />
                <span className="flex-1">{choice.label}</span>
                {deltaLabel(choice.priceDelta) && (
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {deltaLabel(choice.priceDelta)}
                  </span>
                )}
              </Label>
            );
          })}
        </RadioGroup>
      ) : (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger
            id={id}
            aria-labelledby={`${id}-label`}
            aria-invalid={error ? true : undefined}
            className="w-full"
          >
            <SelectValue placeholder={labels.choose} />
          </SelectTrigger>
          <SelectContent>
            {option.choices.map((choice) => (
              <SelectItem key={choice.value} value={choice.value}>
                {choice.label}
                {deltaLabel(choice.priceDelta) && (
                  <span className="text-muted-foreground"> {deltaLabel(choice.priceDelta)}</span>
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
