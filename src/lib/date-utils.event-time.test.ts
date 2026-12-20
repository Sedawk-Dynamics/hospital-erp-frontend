// ADMIN-342: admission / discharge forms send the time of day, not just a date.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { eventDateTimePayload, eventDateTimeProblem } from './date-utils';

describe('admission / discharge date and time', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T08:10:00.000Z')); // 1:40 PM IST
  });
  afterEach(() => vi.useRealTimers());

  it('sends a typed time as an India-time instant, and a bare date otherwise', () => {
    expect(eventDateTimePayload('2026-12-15', '14:20')).toBe('2026-12-15T14:20:00+05:30');
    expect(new Date(eventDateTimePayload('2026-12-15', '14:20')!).toISOString()).toBe('2026-12-15T08:50:00.000Z');
    expect(eventDateTimePayload('2026-12-18', '')).toBe('2026-12-18');
    expect(eventDateTimePayload('', '10:00')).toBeUndefined();
  });

  it('lets today go without a time (the server uses now)', () => {
    expect(eventDateTimeProblem('2026-12-18', '', 'admission')).toBeNull();
    expect(eventDateTimeProblem('2026-12-18', '13:30', 'admission')).toBeNull();
  });

  it('asks for the time on an earlier day', () => {
    expect(eventDateTimeProblem('2026-12-15', '', 'discharge')).toMatch(/Enter the discharge time/);
    expect(eventDateTimeProblem('2026-12-15', '09:05', 'discharge')).toBeNull();
  });

  it('refuses a future date or a later time today', () => {
    expect(eventDateTimeProblem('2026-12-19', '10:00', 'admission')).toMatch(/cannot be in the future/);
    expect(eventDateTimeProblem('2026-12-18', '15:00', 'discharge')).toMatch(/Discharge time cannot be in the future/);
    expect(eventDateTimeProblem('', '', 'admission')).toMatch(/Enter the admission date/);
  });
});
