'use client';

import type { ProductOption } from '@macrodetails/contracts';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatMessage } from '@/i18n/format';
import { cn } from '@/lib/utils';

const SINGLE_LINE_MAX_LENGTH = 40;

type TextOption = Extract<ProductOption, { type: 'text' }>;

export interface TextOptionFieldLabels {
  optional: string;
  charactersLeft: string;
  charactersOver: string;
}

interface TextOptionFieldProps {
  option: TextOption;
  value: string;
  error: string | undefined;
  labels: TextOptionFieldLabels;
  onChange: (value: string) => void;
}

export function TextOptionField({ option, value, error, labels, onChange }: TextOptionFieldProps) {
  const id = `option-${option.key}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const remaining = option.maxLength - value.length;
  const Control = option.maxLength <= SINGLE_LINE_MAX_LENGTH ? Input : Textarea;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {option.label}
        {!option.required && (
          <span className="font-normal text-muted-foreground"> {labels.optional}</span>
        )}
      </Label>
      <Control
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        required={option.required}
      />
      <p
        id={hintId}
        className={cn(
          'text-xs tabular-nums',
          remaining < 0 ? 'text-destructive' : 'text-muted-foreground',
        )}
      >
        {remaining < 0
          ? formatMessage(labels.charactersOver, { count: -remaining })
          : formatMessage(labels.charactersLeft, { count: remaining })}
      </p>
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
