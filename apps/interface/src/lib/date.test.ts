/**
 * Tests for lib/date.ts — Issue #1919
 * Closes coverage gap; target ≥ 85% lines/branches/functions/statements.
 */
import { describe, it, expect } from 'vitest';

import {
  resolveTimezone,
  toValidDate,
  formatDate,
  formatTime,
  formatDeadline,
  formatRelativeDeadline,
  formatTimeLeft,
} from './date';

// ── toValidDate ───────────────────────────────────────────────────────────────

describe('toValidDate', () => {
  it('returns null for null', () => expect(toValidDate(null)).toBeNull());
  it('returns null for undefined', () => expect(toValidDate(undefined)).toBeNull());
  it('returns null for invalid string', () => expect(toValidDate('not-a-date')).toBeNull());
  it('returns null for NaN numeric', () => expect(toValidDate(Number.NaN)).toBeNull());

  it('parses ISO string', () => {
    expect(toValidDate('2025-01-05T00:00:00Z')?.toISOString()).toBe('2025-01-05T00:00:00.000Z');
  });
  it('passes through a valid Date object', () => {
    const d = new Date('2025-01-05T00:00:00Z');
    expect(toValidDate(d)).toBe(d);
  });
  it('parses a numeric timestamp', () => {
    const ts = new Date('2025-06-01T00:00:00Z').getTime();
    expect(toValidDate(ts)?.toISOString()).toBe('2025-06-01T00:00:00.000Z');
  });
});

// ── resolveTimezone ───────────────────────────────────────────────────────────

describe('resolveTimezone', () => {
  it('returns a non-empty string', () => {
    const tz = resolveTimezone();
    expect(typeof tz).toBe('string');
    expect(tz.length).toBeGreaterThan(0);
  });
});

// ── formatDate ────────────────────────────────────────────────────────────────

describe('formatDate', () => {
  const utcDate = '2025-01-05T12:00:00Z';

  it('formats in UTC', () => {
    expect(formatDate(utcDate, { timezone: 'UTC', locale: 'en-US' })).toBe('Jan 5, 2025');
  });

  it('handles timezone day rollover (Tokyo)', () => {
    expect(
      formatDate('2025-01-05T23:30:00Z', { timezone: 'Asia/Tokyo', locale: 'en-US' })
    ).toBe('Jan 6, 2025');
  });

  it('returns empty string for null', () => expect(formatDate(null)).toBe(''));
  it('returns empty string for invalid string', () => expect(formatDate('invalid')).toBe(''));

  it('falls back gracefully for invalid timezone', () => {
    expect(formatDate(utcDate, { timezone: 'Not/AZone', locale: 'en-US' })).toBe('Jan 5, 2025');
  });

  it('formats in New York timezone (same day)', () => {
    // 12:00 UTC → 07:00 ET; still Jan 5
    expect(
      formatDate(utcDate, { timezone: 'America/New_York', locale: 'en-US' })
    ).toBe('Jan 5, 2025');
  });
});

// ── formatTime ────────────────────────────────────────────────────────────────

describe('formatTime', () => {
  it('formats 12:00 UTC', () => {
    const result = formatTime('2025-01-05T12:00:00Z', { timezone: 'UTC', locale: 'en-US' });
    expect(result).toMatch(/12:00/);
  });

  it('returns empty string for null', () => expect(formatTime(null)).toBe(''));
  it('returns empty string for invalid input', () => expect(formatTime('bad')).toBe(''));
});

// ── formatDeadline ────────────────────────────────────────────────────────────

describe('formatDeadline', () => {
  const deadline = '2025-06-15T18:30:00Z';

  it('includes date and time by default', () => {
    const result = formatDeadline(deadline, { timezone: 'UTC', locale: 'en-US' });
    expect(result).toContain('Jun 15, 2025');
    expect(result).toMatch(/6:30/);
  });

  it('omits time when includeTime is false', () => {
    expect(
      formatDeadline(deadline, { timezone: 'UTC', locale: 'en-US', includeTime: false })
    ).toBe('Jun 15, 2025');
  });

  it('handles DST boundary (US spring forward 2025-03-09)', () => {
    // 07:00 UTC = 03:00 EDT (UTC-4 after DST switch)
    const result = formatDeadline('2025-03-09T07:00:00Z', {
      timezone: 'America/New_York',
      locale: 'en-US',
    });
    expect(result).toContain('Mar 9, 2025');
    expect(result).toMatch(/3:00/);
  });

  it('returns empty string for null', () => expect(formatDeadline(null)).toBe(''));
  it('returns empty string for invalid string', () => expect(formatDeadline('nope')).toBe(''));
});

// ── formatRelativeDeadline ────────────────────────────────────────────────────

describe('formatRelativeDeadline', () => {
  const now = new Date('2025-01-05T12:00:00Z');

  it('formats future deadline in days', () => {
    expect(formatRelativeDeadline('2025-01-07T12:00:00Z', now)).toBe('in 2 days');
  });

  it('formats past deadline in hours', () => {
    expect(formatRelativeDeadline('2025-01-05T09:00:00Z', now)).toBe('3 hours ago');
  });

  it('formats near future in minutes', () => {
    expect(formatRelativeDeadline('2025-01-05T12:30:00Z', now)).toBe('in 30 minutes');
  });

  it('returns empty string for null deadline', () => {
    expect(formatRelativeDeadline(null, now)).toBe('');
  });

  it('returns empty string for null reference', () => {
    expect(formatRelativeDeadline('2025-01-07T12:00:00Z', null)).toBe('');
  });

  it('formats in months for 2-month gap', () => {
    const result = formatRelativeDeadline('2025-03-05T12:00:00Z', now);
    expect(result).toMatch(/month/);
  });

  it('formats in years for >365 day gap', () => {
    const result = formatRelativeDeadline('2026-02-05T12:00:00Z', now);
    expect(result).toMatch(/year/);
  });
});

// ── formatTimeLeft ────────────────────────────────────────────────────────────

describe('formatTimeLeft', () => {
  const now = new Date('2025-01-05T12:00:00Z');

  it('formats days and hours', () => {
    expect(formatTimeLeft('2025-01-07T15:00:00Z', now)).toBe('2d 3h');
  });

  it('formats days only (no remaining hours)', () => {
    expect(formatTimeLeft('2025-01-07T12:00:00Z', now)).toBe('2d');
  });

  it('formats hours and minutes', () => {
    expect(formatTimeLeft('2025-01-05T14:30:00Z', now)).toBe('2h 30m');
  });

  it('formats hours only (no remaining minutes)', () => {
    expect(formatTimeLeft('2025-01-05T14:00:00Z', now)).toBe('2h');
  });

  it('formats minutes only', () => {
    expect(formatTimeLeft('2025-01-05T12:45:00Z', now)).toBe('45m');
  });

  it('formats sub-minute as <1m', () => {
    expect(formatTimeLeft('2025-01-05T12:00:30Z', now)).toBe('<1m');
  });

  it('marks past deadline as Overdue', () => {
    expect(formatTimeLeft('2025-01-05T11:00:00Z', now)).toBe('Overdue');
  });

  it('marks exactly-now deadline as Overdue', () => {
    expect(formatTimeLeft(now.toISOString(), now)).toBe('Overdue');
  });

  it('returns empty string for null deadline', () => {
    expect(formatTimeLeft(null, now)).toBe('');
  });

  it('returns empty string for null reference', () => {
    expect(formatTimeLeft('2025-01-07T12:00:00Z', null)).toBe('');
  });
});
