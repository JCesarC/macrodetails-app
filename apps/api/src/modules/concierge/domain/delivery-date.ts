import { maxLeadTimeHours } from './delivery-deadline.js';

const CAMPECHE_TIME_ZONE = 'America/Merida';
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

const isoDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAMPECHE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar day in Campeche at the given instant, `YYYY-MM-DD`. */
export function campecheDay(instant: Date): string {
  return isoDay.format(instant);
}

export function arrivesOn(deliveryDate: string, leadTimeHours: number, now: Date): boolean {
  const available = maxLeadTimeHours(deliveryDate, now);
  return available !== null && leadTimeHours <= available;
}

/** First day a product can arrive: the day it is ready, or the next one if it is ready too late. */
export function earliestDeliveryDate(leadTimeHours: number, now: Date): string {
  const readyOn = campecheDay(new Date(now.getTime() + leadTimeHours * MS_PER_HOUR));
  return arrivesOn(readyOn, leadTimeHours, now) ? readyOn : dayAfter(readyOn);
}

function dayAfter(day: string): string {
  return new Date(Date.parse(day) + MS_PER_DAY).toISOString().slice(0, 10);
}

export function secondsUntilNextCampecheDay(now: Date): number {
  const midnight = Date.parse(`${dayAfter(campecheDay(now))}T00:00:00-06:00`);
  return Math.ceil((midnight - now.getTime()) / 1000);
}
