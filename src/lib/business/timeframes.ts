/*
 * Timeframes for the dashboard and the lead list's "Created" filter
 * (requirements: "Timeframe option in dashboard: Month / Quarter / Months /
 * Yearly / Lifetime").
 *
 * Boundaries are in Indian time (IST, UTC+5:30, no daylight saving), since
 * the server runs in UTC: "this month" starts at midnight IST on the 1st.
 * "This year" is the Indian financial year, starting 1 April.
 */

export type Timeframe = "MONTH" | "QUARTER" | "SIX_MONTHS" | "YEAR" | "LIFETIME";

export const TIMEFRAMES: { value: Timeframe; label: string }[] = [
  { value: "MONTH", label: "This month" },
  { value: "QUARTER", label: "This quarter" },
  { value: "SIX_MONTHS", label: "Last 6 months" },
  { value: "YEAR", label: "This financial year" },
  { value: "LIFETIME", label: "Lifetime" },
];

export const TIMEFRAME_VALUES = TIMEFRAMES.map((t) => t.value) as [Timeframe, ...Timeframe[]];

const IST_OFFSET_MS = 330 * 60 * 1000;

/** The UTC instant of midnight IST on the given IST calendar date (month may overflow). */
const istMidnight = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day) - IST_OFFSET_MS);

/**
 * When a timeframe starts, or null for Lifetime (no lower bound).
 *  - MONTH: the 1st of the current month
 *  - QUARTER: the 1st of the current quarter (Jan, Apr, Jul, Oct; the same
 *    boundaries as financial-year quarters)
 *  - SIX_MONTHS: midnight on the same date six months ago
 *  - YEAR: 1 April of the current financial year
 */
export function timeframeStart(timeframe: Timeframe, now: Date = new Date()): Date | null {
  // The IST calendar date, read from a clock shifted to IST.
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth();
  const d = ist.getUTCDate();
  switch (timeframe) {
    case "MONTH":
      return istMidnight(y, m, 1);
    case "QUARTER":
      return istMidnight(y, m - (m % 3), 1);
    case "SIX_MONTHS":
      return istMidnight(y, m - 6, d);
    case "YEAR":
      return istMidnight(m >= 3 ? y : y - 1, 3, 1);
    case "LIFETIME":
      return null;
  }
}

export function timeframeLabel(timeframe: Timeframe): string {
  return TIMEFRAMES.find((t) => t.value === timeframe)?.label ?? timeframe;
}
