const DELIVERY_DEADLINE = 'T18:00:00-06:00';
const MS_PER_HOUR = 3_600_000;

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
  const deadline = Date.parse(`${deliveryDate}${DELIVERY_DEADLINE}`);
  const hours = Math.floor((deadline - now.getTime()) / MS_PER_HOUR);
  return hours >= 0 ? hours : null;
}
