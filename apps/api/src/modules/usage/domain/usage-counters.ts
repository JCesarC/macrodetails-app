/** Port: counters shared by every instance of the API. */
export abstract class UsageCounters {
  /** Adds atomically and returns the new total. The counter disappears after `expiresAt`. */
  abstract add(key: string, amount: number, expiresAt: Date): Promise<number>;
}
