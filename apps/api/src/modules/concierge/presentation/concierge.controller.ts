import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  RequestMethod,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import {
  ConciergeEventSchema,
  ConciergeRequestSchema,
  type ConciergeEvent,
  type ConciergeRequest,
} from '@macrodetails/contracts';
import { Observable } from 'rxjs';
import { RunConciergeTurnUseCase } from '../application/run-concierge-turn.use-case.js';
import { ConciergeTurnError } from '../domain/concierge-turn-error.js';
import { ConciergeEnabledGuard } from './concierge-enabled.guard.js';
import { ConciergeRateLimitGuard } from './concierge-rate-limit.guard.js';

@Controller('concierge')
@UseGuards(ConciergeEnabledGuard, ConciergeRateLimitGuard)
export class ConciergeController {
  constructor(private readonly runTurn: RunConciergeTurnUseCase) {}

  @Sse('messages', { method: RequestMethod.POST })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ask the gift concierge for a recommendation',
    description:
      'Send the whole conversation, oldest message first. The answer is a stream of server-sent ' +
      'events: any number of `step` events while the agent works, then exactly one `reply` or ' +
      '`error`. Every recommended product exists and respects the limits in `understood`. ' +
      'An `error` with code `daily-limit` means that the budget of the day is spent.',
  })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({
    description: 'Each event carries `type` in its `event:` line and `data` as JSON',
    standardSchema: ConciergeEventSchema,
  })
  @ApiBadRequestResponse({ description: 'The conversation is empty, too long or malformed' })
  @ApiTooManyRequestsResponse({
    description: 'Too many messages from this address: wait the seconds in `Retry-After`',
  })
  @ApiServiceUnavailableResponse({ description: 'The concierge is turned off' })
  ask(
    @Body({ schema: ConciergeRequestSchema }) request: ConciergeRequest,
  ): Observable<MessageEvent> {
    return new Observable<ConciergeEvent>((subscriber) => {
      const shopperLeft = new AbortController();

      this.runTurn
        .execute(request, {
          signal: shopperLeft.signal,
          onActivity: (activity) => subscriber.next({ type: 'step', data: { activity } }),
        })
        .then(
          (reply) => subscriber.next({ type: 'reply', data: reply }),
          (error: unknown) => subscriber.next(toErrorEvent(error)),
        )
        .finally(() => subscriber.complete());

      return () => shopperLeft.abort();
    });
  }
}

function toErrorEvent(error: unknown): ConciergeEvent {
  const code = error instanceof ConciergeTurnError ? error.code : 'unavailable';
  return { type: 'error', data: { code: code === 'cancelled' ? 'unavailable' : code } };
}
