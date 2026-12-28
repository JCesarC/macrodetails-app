import { Injectable, Logger } from '@nestjs/common';
import type {
  ConciergeActivity,
  ConciergeErrorCode,
  ConciergeReply,
  ConciergeRequest,
} from '@macrodetails/contracts';
import { toProductSummary } from '../../catalog/index.js';
import { ConciergeTurnError } from '../domain/concierge-turn-error.js';
import { maxLeadTimeHours } from '../domain/delivery-deadline.js';
import { groundReply, type GiftLimits, type GroundingResult } from '../domain/ground-reply.js';
import { LanguageModel, type ModelConversation } from '../domain/language-model.js';
import { hasContactOrLink } from '../domain/contact-or-link.js';
import { pesosToCentavos } from '../domain/pesos.js';
import type { ReplyDraft } from '../domain/reply-draft.js';
import { revisionNote } from '../domain/revision-note.js';
import { shownGifts } from '../domain/shown-gifts.js';
import { DailyBudget, type Reservation } from './daily-budget.js';
import { runAgentLoop, type LoopOutcome, type ToolHandlers } from './run-agent-loop.js';
import type { TurnContext } from './tools/concierge-tool.js';
import { ConciergeToolbox } from './tools/concierge-toolbox.js';

const MAX_MODEL_CALLS = 6;
const TURN_TIMEOUT_MS = 60_000;

/** Below every lead time, so no product passes when the requested day is already closed. */
const NOTHING_ARRIVES = -1;

type StopReason = Extract<LoopOutcome, { kind: 'stopped' }>['reason'];

const ERROR_CODES: Record<Exclude<StopReason, 'cancelled'>, ConciergeErrorCode> = {
  refusal: 'refused',
  'max-tokens': 'incomplete',
  'invalid-output': 'incomplete',
  'step-limit': 'incomplete',
};

export interface TurnOptions {
  /** Aborted when the shopper leaves. */
  signal: AbortSignal;
  now?: Date;
  onActivity?: (activity: ConciergeActivity) => void;
}

/**
 * Answers one message of the shopper. The model explores the catalog with
 * tools and drafts a reply; every recommendation is then checked against
 * the products the tools returned and the limits the shopper stated. If any
 * fails, the model gets one chance to correct its reply, and whatever still
 * fails is dropped. The reply never contains a product that was not checked.
 * A turn only starts while the budget of the day can pay for it.
 */
@Injectable()
export class RunConciergeTurnUseCase {
  private readonly logger = new Logger(RunConciergeTurnUseCase.name);

  constructor(
    private readonly model: LanguageModel,
    private readonly toolbox: ConciergeToolbox,
    private readonly budget: DailyBudget,
  ) {}

  /** @throws {ConciergeTurnError} When the turn ends without a reply. */
  async execute(
    { messages }: ConciergeRequest,
    { signal, now = new Date(), onActivity = () => {} }: TurnOptions,
  ): Promise<ConciergeReply> {
    const startedAt = performance.now();
    const timeout = AbortSignal.timeout(TURN_TIMEOUT_MS);
    const turnSignal = AbortSignal.any([signal, timeout]);
    const turn: TurnContext = { now, seen: new Map(), shown: shownGifts(messages) };
    let conversation: ModelConversation | undefined;
    let outcome: string = 'reply';
    let reservation: Reservation | undefined;

    try {
      reservation = await this.budget.reserve(now);
      conversation = this.model.startConversation({
        messages,
        tools: this.toolbox.definitions,
        now,
        signal: turnSignal,
      });
      const tools = this.toolbox.handlersFor(turn, onActivity);
      return await this.answer(conversation, tools, turn, turnSignal);
    } catch (error) {
      const failure = this.toTurnError(error, signal, timeout);
      outcome = failure.code;
      throw failure;
    } finally {
      await reservation?.settle({
        costUsd: conversation ? conversation.usage.costUsd : 0,
        interrupted: outcome === 'cancelled' || outcome === 'timeout',
      });
      this.logTurn(outcome, conversation, performance.now() - startedAt);
    }
  }

  private async answer(
    conversation: ModelConversation,
    tools: ToolHandlers,
    turn: TurnContext,
    signal: AbortSignal,
  ): Promise<ConciergeReply> {
    const first = await runAgentLoop(conversation, tools, { maxSteps: MAX_MODEL_CALLS, signal });
    if (first.kind === 'stopped') throw stoppedError(first.reason);

    const limits = limitsFrom(first.draft, turn.now);
    const checked = groundReply(first.draft.recommendations, turn.seen, limits);
    const callsLeft = MAX_MODEL_CALLS - conversation.usage.calls;
    if (checked.rejected.length === 0 || callsLeft <= 0) return toReply(first.draft, checked);

    conversation.requestRevision(revisionNote(checked.rejected));
    const second = await runAgentLoop(conversation, tools, { maxSteps: callsLeft, signal });
    if (second.kind === 'stopped') return toReply(first.draft, checked);

    const revised: ReplyDraft = { ...second.draft, understood: first.draft.understood };
    return toReply(revised, groundReply(revised.recommendations, turn.seen, limits));
  }

  private toTurnError(error: unknown, signal: AbortSignal, timeout: AbortSignal) {
    if (signal.aborted) return new ConciergeTurnError('cancelled', { cause: error });
    if (timeout.aborted) return new ConciergeTurnError('timeout', { cause: error });
    if (error instanceof ConciergeTurnError) return error;

    this.logger.error('The concierge turn failed', (error as Error).stack);
    return new ConciergeTurnError('unavailable', { cause: error });
  }

  /** One line per turn with its cost. It never includes what the shopper wrote. */
  private logTurn(outcome: string, conversation: ModelConversation | undefined, ms: number) {
    this.logger.log(
      JSON.stringify({
        event: 'concierge-turn',
        outcome,
        model: this.model.model,
        durationMs: Math.round(ms),
        ...conversation?.usage,
      }),
    );
  }
}

function stoppedError(reason: StopReason): ConciergeTurnError {
  return new ConciergeTurnError(reason === 'cancelled' ? reason : ERROR_CODES[reason]);
}

function limitsFrom({ understood }: ReplyDraft, now: Date): GiftLimits {
  const { budgetPesos, excludeAllergens, deliveryDate } = understood;
  return {
    maxPrice: budgetPesos === null ? undefined : pesosToCentavos(budgetPesos),
    excludeAllergens,
    maxLeadTimeHours:
      deliveryDate === null ? undefined : (maxLeadTimeHours(deliveryDate, now) ?? NOTHING_ARRIVES),
  };
}

/** A reply whose products were all rejected describes gifts that cannot be shown, so it is an error. */
function toReply(draft: ReplyDraft, { accepted, rejected }: GroundingResult): ConciergeReply {
  if (accepted.length === 0 && rejected.length > 0) throw new ConciergeTurnError('incomplete');

  const texts = [draft.message, draft.followUpQuestion, ...accepted.map(({ reason }) => reason)];
  if (texts.some((text) => text !== null && hasContactOrLink(text))) {
    throw new ConciergeTurnError('refused');
  }

  const { budgetPesos, excludeAllergens, deliveryDate, occasion } = draft.understood;
  return {
    message: draft.message,
    recommendations: accepted.map(({ product, reason }) => ({
      product: toProductSummary(product, product.vendor),
      reason,
    })),
    understood: {
      budget:
        budgetPesos === null ? null : { amount: pesosToCentavos(budgetPesos), currency: 'MXN' },
      excludeAllergens,
      deliveryDate,
      occasion,
    },
    followUpQuestion: draft.followUpQuestion,
  };
}
