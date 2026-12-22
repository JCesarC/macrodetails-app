/**
 * Whole hours left between `now` and the delivery deadline of a day: 18:00
 * in Campeche (America/Merida, UTC-6 all year). A product arrives on time
 * when its lead time is not longer than this. Partial hours round down,
 * because rounding up would promise time that does not exist.
 * @param deliveryDate Calendar day in Campeche, `YYYY-MM-DD`.
 * @param now Current instant, received so the result does not depend on the clock.
 * @returns The hours left, 0 included, or null when the deadline has passed.
 */
export function maxLeadTimeHours(deliveryDate: string, now: Date): number | null {
  throw new Error('AI-03 exercise 2: implement maxLeadTimeHours (see the guide)');
}
