import type { ConciergeErrorCode } from '@macrodetails/contracts';

/**
 * What ended the turn, finer than the public code: several reasons share one
 * code. It is written to the log and to the eval report, so `detail` names
 * fields and rules, never text of the shopper or of the model.
 */
export interface FailureReason {
  reason?:
    'refusal' | 'max-tokens' | 'invalid-output' | 'step-limit' | 'all-rejected' | 'contact-or-link';
  detail?: string;
}

/** A turn that ended without a reply. `cancelled` means that the shopper left. */
export class ConciergeTurnError extends Error implements FailureReason {
  readonly reason: FailureReason['reason'];
  readonly detail: FailureReason['detail'];

  constructor(
    readonly code: ConciergeErrorCode | 'cancelled',
    { reason, detail, ...options }: FailureReason & ErrorOptions = {},
  ) {
    super(`The concierge turn ended without a reply: ${code}`, options);
    this.name = 'ConciergeTurnError';
    this.reason = reason;
    this.detail = detail;
  }
}
