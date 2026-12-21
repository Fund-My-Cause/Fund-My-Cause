
import { describe, it, expect } from "vitest";

import {
  resolveTimezone,
  toValidDate,
  formatDate,
  formatTime,
  formatDeadline,
  formatRelativeDeadline,
  formatTimeLeft,
} from "./date";

describe("date utils", () => {
  describe("toValidDate", () => {
    it("returns null for null and undefined", () => {
      expect(toValidDate(null)).toBeNull();
      expect(toValidDate(undefined)).toBeNull();
    });

    it("returns null for invalid inputs", () => {
      expect(toValidDate("not-a-date")).toBeNull();
      expect(toValidDate(Number.NaN)).toBeNull();
    });

    it("parses an ISO string", () => {
      expect(toValidDate("2025-01-05T00:00:00Z")?.toISOString()).toBe(
        "2025-01-05T00:00:00.000Z",
      );
    });

    it("passes through a valid Date object", () => {
      const date = new Date("2025-01-05T00:00:00Z");
      expect(toValidDate(date)).toBe(date);
    });

    it("parses a numeric timestamp", () => {
      const timestamp = new Date("2025-06-01T00:00:00Z").getTime();

      expect(toValidDate(timestamp)?.toISOString()).toBe(
        "2025-06-01T00:00:00.000Z",
      );
    });
  });

  describe("resolveTimezone", () => {
    it("returns a non-empty string", () => {
      const timezone = resolveTimezone();

      expect(typeof timezone).toBe("string");
      expect(timezone.length).toBeGreaterThan(0);
    });
  });

  describe("formatDate", () => {
    const date = "2025-01-05T12:00:00Z";

    it("formats in UTC", () => {
      expect(formatDate(date, { timezone: "UTC", locale: "en-US" })).toBe(
        "Jan 5, 2025",
      );
    });

    it("formats in New York timezone", () => {
      expect(
        formatDate(date, {
          timezone: "America/New_York",
          locale: "en-US",
        }),
      ).toBe("Jan 5, 2025");
    });

    it("handles timezone day rollover in Tokyo", () => {
      expect(
        formatDate("2025-01-05T23:30:00Z", {
          timezone: "Asia/Tokyo",
          locale: "en-US",
        }),
      ).toBe("Jan 6, 2025");
    });

    it("returns empty string for null input", () => {
      expect(formatDate(null)).toBe("");
    });

    it("returns empty string for invalid input", () => {
      expect(formatDate("invalid")).toBe("");
    });

    it("falls back gracefully for invalid timezone", () => {
      expect(
        formatDate(date, {
          timezone: "Not/AZone",
          locale: "en-US",
        }),
      ).toBe("Jan 5, 2025");
    });
  });

  describe("formatTime", () => {
    it("formats time in the given timezone", () => {
      const result = formatTime("2025-01-05T12:00:00Z", {
        timezone: "UTC",
        locale: "en-US",
      });

      expect(result).toMatch(/12:00/);
    });

    it("returns empty string for null input", () => {
      expect(formatTime(null)).toBe("");
    });

    it("returns empty string for invalid input", () => {
      expect(formatTime("bad")).toBe("");
    });
  });

  describe("formatDeadline", () => {
    const deadline = "2025-06-15T18:30:00Z";

    it("includes date and time by default", () => {
      const result = formatDeadline(deadline, {
        timezone: "UTC",
        locale: "en-US",
      });

      expect(result).toContain("Jun 15, 2025");
      expect(result).toMatch(/6:30/);
    });

    it("omits time when includeTime is false", () => {
      expect(
        formatDeadline(deadline, {
          timezone: "UTC",
          locale: "en-US",
          includeTime: false,
        }),
      ).toBe("Jun 15, 2025");
    });

    it("handles DST boundaries", () => {
      // 07:00 UTC = 03:00 EDT after the spring DST transition.
      const result = formatDeadline("2025-03-09T07:00:00Z", {
        timezone: "America/New_York",
        locale: "en-US",
      });

      expect(result).toContain("Mar 9, 2025");
      expect(result).toMatch(/3:00/);
    });

    it("returns empty string for null input", () => {
      expect(formatDeadline(null)).toBe("");
    });

    it("returns empty string for invalid input", () => {
      expect(formatDeadline("nope")).toBe("");
    });
  });

  describe("formatRelativeDeadline", () => {
    const now = new Date("2025-01-05T12:00:00Z");

    it("formats future deadlines in days", () => {
      expect(
        formatRelativeDeadline("2025-01-07T12:00:00Z", now),
      ).toBe("in 2 days");
    });

    it("formats past deadlines in hours", () => {
      expect(
        formatRelativeDeadline("2025-01-05T09:00:00Z", now),
      ).toBe("3 hours ago");
    });

    it("formats near future deadlines in minutes", () => {
      expect(
        formatRelativeDeadline("2025-01-05T12:30:00Z", now),
      ).toBe("in 30 minutes");
    });

    it("returns empty string for null deadline", () => {
      expect(formatRelativeDeadline(null, now)).toBe("");
    });

    it("returns empty string for null reference", () => {
      expect(
        formatRelativeDeadline("2025-01-07T12:00:00Z", null),
      ).toBe("");
    });

    it("formats deadlines in months", () => {
      const result = formatRelativeDeadline(
        "2025-03-05T12:00:00Z",
        now,
      );

      expect(result).toMatch(/month/);
    });

    it("formats deadlines in years", () => {
      const result = formatRelativeDeadline(
        "2026-02-05T12:00:00Z",
        now,
      );

      expect(result).toMatch(/year/);
    });
  });

  describe("formatTimeLeft", () => {
    const now = new Date("2025-01-05T12:00:00Z");

    it("formats days and hours", () => {
      expect(formatTimeLeft("2025-01-07T15:00:00Z", now)).toBe(
        "2d 3h",
      );
    });

    it("formats days only when there are no remaining hours", () => {
      expect(formatTimeLeft("2025-01-07T12:00:00Z", now)).toBe(
        "2d",
      );
    });

    it("formats hours and minutes", () => {
      expect(formatTimeLeft("2025-01-05T14:30:00Z", now)).toBe(
        "2h 30m",
      );
    });

    it("formats hours only when there are no remaining minutes", () => {
      expect(formatTimeLeft("2025-01-05T14:00:00Z", now)).toBe(
        "2h",
      );
    });

    it("formats minutes only", () => {
      expect(formatTimeLeft("2025-01-05T12:45:00Z", now)).toBe(
        "45m",
      );
    });

    it("formats sub-minute deadlines as less than one minute", () => {
      expect(formatTimeLeft("2025-01-05T12:00:30Z", now)).toBe(
        "<1m",
      );
    });

    it("marks past deadlines as overdue", () => {
      expect(formatTimeLeft("2025-01-05T11:00:00Z", now)).toBe(
        "Overdue",
      );
    });

    it("marks exactly-now deadlines as overdue", () => {
      expect(formatTimeLeft(now.toISOString(), now)).toBe(
        "Overdue",
      );
    });

    it("returns empty string for null deadline", () => {
      expect(formatTimeLeft(null, now)).toBe("");
    });

    it("returns empty string for null reference", () => {
      expect(
        formatTimeLeft("2025-01-07T12:00:00Z", null),
      ).toBe("");
    });
  });
});
