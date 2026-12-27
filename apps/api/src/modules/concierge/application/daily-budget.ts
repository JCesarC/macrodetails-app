import { Logger } from '@nestjs/common';
import { ConciergeTurnError } from '../domain/concierge-turn-error.js';
import { campecheDay } from '../domain/delivery-date.js';
import type { UsageCounters } from '../domain/usage-counters.js';

const MICRO_USD = 1_000_000;
const COUNTER_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface BudgetLimits {
  dailyUsd: number;
  /** Set aside before a turn starts, so turns in parallel cannot all pass an almost spent budget. */
  turnReserveUsd: number;
}

export interface TurnCost {
  /** Null when the price of the model is unknown. */
  costUsd: number | null;
  /** The turn was cut with a request in flight, which the provider bills but never reports. */
  interrupted: boolean;
}

export interface Reservation {
  /** Replaces the amount set aside with what the turn cost. It never throws. */
  settle(cost: TurnCost): Promise<void>;
}

/** Spend of the concierge per day in Campeche, kept in micro dollars to add integers. */
export class DailyBudget {
  private readonly logger = new Logger(DailyBudget.name);

  constructor(
    private readonly counters: UsageCounters,
    private readonly limits: BudgetLimits,
  ) {}

  /** @throws {ConciergeTurnError} `daily-limit` when what is left does not cover one more turn. */
  async reserve(now: Date): Promise<Reservation> {
    const key = `spend:${campecheDay(now)}`;
    const expiresAt = new Date(now.getTime() + COUNTER_TTL_MS);
    const reserved = Math.ceil(this.limits.turnReserveUsd * MICRO_USD);
    const add = (amount: number) => this.counters.add(key, amount, expiresAt);

    if ((await add(reserved)) > this.limits.dailyUsd * MICRO_USD) {
      await add(-reserved);
      throw new ConciergeTurnError('daily-limit');
    }

    return {
      settle: async ({ costUsd, interrupted }) => {
        const cost = costUsd === null ? reserved : Math.ceil(costUsd * MICRO_USD);
        const charged = interrupted ? Math.max(cost, reserved) : cost;
        try {
          await add(charged - reserved);
        } catch (error) {
          this.logger.error('The cost of a turn was not recorded', (error as Error).stack);
        }
      },
    };
  }
}
