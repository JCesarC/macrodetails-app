import { ServiceUnavailableException, type MessageEvent } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { lastValueFrom, toArray } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../../../config/env.js';
import type { RunConciergeTurnUseCase } from '../application/run-concierge-turn.use-case.js';
import { ConciergeTurnError } from '../domain/concierge-turn-error.js';
import { ConciergeEnabledGuard } from './concierge-enabled.guard.js';
import { ConciergeController } from './concierge.controller.js';

const request = { messages: [{ role: 'user' as const, content: 'Hola' }] };
const execute = vi.fn<RunConciergeTurnUseCase['execute']>();
const controller = new ConciergeController({ execute } as unknown as RunConciergeTurnUseCase);
const eventsOf = (): Promise<MessageEvent[]> =>
  lastValueFrom(controller.ask(request).pipe(toArray()));

describe('ConciergeController', () => {
  it('ends the stream with an error event instead of breaking it', async () => {
    execute.mockImplementation((_request, { onActivity }) => {
      onActivity?.('searching-catalog');
      return Promise.reject(new ConciergeTurnError('timeout'));
    });

    expect(await eventsOf()).toEqual([
      { type: 'step', data: { activity: 'searching-catalog' } },
      { type: 'error', data: { code: 'timeout' } },
    ]);
  });

  it('cancels the turn when the shopper closes the connection', () => {
    execute.mockReturnValue(new Promise(() => {}));

    const subscription = controller.ask(request).subscribe();
    const { signal } = execute.mock.lastCall![1];
    expect(signal.aborted).toBe(false);

    subscription.unsubscribe();
    expect(signal.aborted).toBe(true);
  });
});

describe('ConciergeEnabledGuard', () => {
  const guard = (enabled: boolean) =>
    new ConciergeEnabledGuard({ get: () => enabled } as unknown as ConfigService<Env, true>);

  it('only lets requests through while the concierge is on', () => {
    expect(guard(true).canActivate()).toBe(true);
    expect(() => guard(false).canActivate()).toThrow(ServiceUnavailableException);
  });
});
