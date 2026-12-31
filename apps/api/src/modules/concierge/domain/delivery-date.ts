import { campecheDay, dayAfter } from '../../../shared/campeche-day.js';
import { maxLeadTimeHours } from './delivery-deadline.js';

const MS_PER_HOUR = 3_600_000;

export { campecheDay };

export function arrivesOn(deliveryDate: string, leadTimeHours: number, now: Date): boolean {
  const available = maxLeadTimeHours(deliveryDate, now);
  return available !== null && leadTimeHours <= available;
}

/** First day a product can arrive: the day it is ready, or the next one if it is ready too late. */
export function earliestDeliveryDate(leadTimeHours: number, now: Date): string {
  const readyOn = campecheDay(new Date(now.getTime() + leadTimeHours * MS_PER_HOUR));
  return arrivesOn(readyOn, leadTimeHours, now) ? readyOn : dayAfter(readyOn);
}
