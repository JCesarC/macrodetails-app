import { UsageCounters } from '../../src/modules/usage/index.js';

export class InMemoryUsageCounters extends UsageCounters {
  readonly totals = new Map<string, number>();

  async add(key: string, amount: number): Promise<number> {
    const total = (this.totals.get(key) ?? 0) + amount;
    this.totals.set(key, total);
    return total;
  }
}
