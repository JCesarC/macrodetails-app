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
import { pairsOverBudget } from '../domain/pairs-over-budget.js';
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

type StoppedLoop = Extract<LoopOutcome, { kind: 'stopped' }>;
type StopReason = StoppedLoop['reason'];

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
    let failure: ConciergeTurnError | undefined;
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
      failure = this.toTurnError(error, signal, timeout);
      throw failure;
    } finally {
      await reservation?.settle({
        costUsd: conversation ? conversation.usage.costUsd : 0,
        interrupted: failure?.code === 'cancelled' || failure?.code === 'timeout',
      });
      this.logTurn(failure, conversation, performance.now() - startedAt);
    }
  }

  private async answer(
    conversation: ModelConversation,
    tools: ToolHandlers,
    turn: TurnContext,
    signal: AbortSignal,
  ): Promise<ConciergeReply> {
    const first = await runAgentLoop(conversation, tools, { maxSteps: MAX_MODEL_CALLS, signal });
    if (first.kind === 'stopped') throw stoppedError(first);

    const limits = limitsFrom(first.draft, turn.now);
    const checked = groundReply(first.draft.recommendations, turn.seen, limits);
    const overBudget =
      first.draft.addsToEarlierGift && limits.maxPrice !== undefined
        ? pairsOverBudget(
            checked.accepted.map(({ product }) => product),
            turn.shown,
            limits.maxPrice,
          )
        : [];
    if (checked.rejected.length === 0 && overBudget.length === 0) {
      return toReply(first.draft, checked);
    }

    const callsLeft = MAX_MODEL_CALLS - conversation.usage.calls;
    if (callsLeft <= 0) return toReply(first.draft, checked, 'step-limit');

    conversation.requestRevision(revisionNote(checked.rejected, overBudget));
    const second = await runAgentLoop(conversation, tools, { maxSteps: callsLeft, signal });
    if (second.kind === 'stopped') return toReply(first.draft, checked, second.reason);

    const revised: ReplyDraft = { ...second.draft, understood: first.draft.understood };
    const rechecked = groundReply(revised.recommendations, turn.seen, limits);
    const lostEveryGift = rechecked.accepted.length === 0 && rechecked.rejected.length > 0;
    return lostEveryGift && checked.accepted.length > 0
      ? toReply(first.draft, checked)
      : toReply(revised, rechecked);
  }

  private toTurnError(error: unknown, signal: AbortSignal, timeout: AbortSignal) {
    if (signal.aborted) return new ConciergeTurnError('cancelled', { cause: error });
    if (timeout.aborted) return new ConciergeTurnError('timeout', { cause: error });
    if (error instanceof ConciergeTurnError) return error;

    this.logger.error('The concierge turn failed', (error as Error).stack);
    return new ConciergeTurnError('unavailable', { cause: error });
  }

  /**
   * One line per turn with its cost and, without a reply, why. It never
   * includes what the shopper or the model wrote.
   */
  private logTurn(
    failure: ConciergeTurnError | undefined,
    conversation: ModelConversation | undefined,
    ms: number,
  ) {
    this.logger.log(
      JSON.stringify({
        event: 'concierge-turn',
        outcome: failure?.code ?? 'reply',
        reason: failure?.reason,
        detail: failure?.detail,
        model: this.model.model,
        durationMs: Math.round(ms),
        ...conversation?.usage,
      }),
    );
  }
}

function stoppedError(stopped: StoppedLoop): ConciergeTurnError {
  if (stopped.reason === 'cancelled') return new ConciergeTurnError('cancelled');
  return new ConciergeTurnError(ERROR_CODES[stopped.reason], {
    reason: stopped.reason,
    detail: stopped.reason === 'invalid-output' ? stopped.detail : undefined,
  });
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

/**
 * A reply whose products were all rejected describes gifts that cannot be shown, so it is an error.
 * @param revisionStop Why the model could not correct the reply, when it could not.
 */
function toReply(
  draft: ReplyDraft,
  { accepted, rejected }: GroundingResult,
  revisionStop?: StopReason,
): ConciergeReply {
  if (accepted.length === 0 && rejected.length > 0) {
    const violations = new Set(rejected.flatMap(({ violations }) => violations));
    const detail = [...violations].join(', ');
    throw new ConciergeTurnError('incomplete', {
      reason: 'all-rejected',
      detail: revisionStop ? `${detail}; revision: ${revisionStop}` : detail,
    });
  }

  const texts = [draft.message, draft.followUpQuestion, ...accepted.map(({ reason }) => reason)];
  if (texts.some((text) => text !== null && hasContactOrLink(text))) {
    throw new ConciergeTurnError('refused', { reason: 'contact-or-link' });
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
