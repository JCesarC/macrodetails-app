import { describe, expect, it } from 'vitest';
import { arrivesOn, campecheDay, earliestDeliveryDate } from './delivery-date.js';

const campeche = (dateTime: string) => new Date(`${dateTime}:00-06:00`);

describe('campecheDay', () => {
  it('is still today at night, when UTC is already tomorrow', () => {
    expect(campecheDay(campeche('2026-12-21T21:00'))).toBe('2026-12-21');
  });
});

describe('arrivesOn', () => {
  it('compares the lead time with the hours left', () => {
    const now = campeche('2026-12-21T14:00');

    expect(arrivesOn('2026-12-22', 28, now)).toBe(true);
    expect(arrivesOn('2026-12-22', 29, now)).toBe(false);
    expect(arrivesOn('2026-12-20', 0, now)).toBe(false);
  });
});

describe('earliestDeliveryDate', () => {
  it('is the same day when the product is ready before the deadline', () => {
    expect(earliestDeliveryDate(4, campeche('2026-12-21T14:00'))).toBe('2026-12-21');
  });

  it('is the next day when the product is ready after the deadline', () => {
    expect(earliestDeliveryDate(5, campeche('2026-12-21T14:00'))).toBe('2026-12-22');
  });

  it('crosses the end of the year', () => {
    expect(earliestDeliveryDate(24, campeche('2026-12-30T19:00'))).toBe('2027-01-01');
  });
});
