import { describe, expect, it } from 'vitest';
import { maxLeadTimeHours } from './delivery-deadline.js';

/** An instant given as Campeche wall-clock time. */
const campeche = (dateTime: string) => new Date(`${dateTime}:00-06:00`);

describe('maxLeadTimeHours', () => {
  it('counts the hours until 18:00 of the delivery day in Campeche', () => {
    expect(maxLeadTimeHours('2026-12-22', campeche('2026-12-21T14:00'))).toBe(28);
  });

  it('rounds a partial hour down', () => {
    expect(maxLeadTimeHours('2026-12-22', campeche('2026-12-21T14:30'))).toBe(27);
  });

  it('accepts a delivery later the same day', () => {
    expect(maxLeadTimeHours('2026-12-21', campeche('2026-12-21T14:00'))).toBe(4);
  });

  it('is right at night, when it is already the next day in UTC', () => {
    expect(maxLeadTimeHours('2026-12-22', campeche('2026-12-21T21:00'))).toBe(21);
  });

  it('returns 0, not null, at the deadline itself', () => {
    expect(maxLeadTimeHours('2026-12-21', campeche('2026-12-21T18:00'))).toBe(0);
  });

  it('returns null once the deadline has passed', () => {
    expect(maxLeadTimeHours('2026-12-21', campeche('2026-12-21T21:00'))).toBeNull();
    expect(maxLeadTimeHours('2026-12-20', campeche('2026-12-21T14:00'))).toBeNull();
  });
});
