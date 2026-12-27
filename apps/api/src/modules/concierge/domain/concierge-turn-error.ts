import type { ConciergeErrorCode } from '@macrodetails/contracts';

/** A turn that ended without a reply. `cancelled` means that the shopper left. */
export class ConciergeTurnError extends Error {
  constructor(
    readonly code: ConciergeErrorCode | 'cancelled',
    options?: ErrorOptions,
  ) {
    super(`The concierge turn ended without a reply: ${code}`, options);
    this.name = 'ConciergeTurnError';
  }
}
