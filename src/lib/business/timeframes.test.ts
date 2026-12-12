import { describe, expect, it } from "vitest";
import { timeframeStart, TIMEFRAMES } from "./timeframes";
import { leadListQuerySchema } from "@/lib/validations/leads";

// 12 Dec 2026, 10:00 IST (04:30 UTC).
const now = new Date("2026-12-12T04:30:00.000Z");
const iso = (d: Date | null) => d?.toISOString() ?? null;

describe("timeframes (IST)", () => {
  it("offers month, quarter, 6 months, financial year and lifetime", () => {
    expect(TIMEFRAMES.map((t) => t.value)).toEqual(["MONTH", "QUARTER", "SIX_MONTHS", "YEAR", "LIFETIME"]);
  });
  it("starts at midnight IST, which is 18:30 UTC the day before", () => {
    expect(iso(timeframeStart("MONTH", now))).toBe("2026-11-30T18:30:00.000Z"); // 1 Dec IST
    expect(iso(timeframeStart("QUARTER", now))).toBe("2026-09-30T18:30:00.000Z"); // 1 Oct IST
    expect(iso(timeframeStart("SIX_MONTHS", now))).toBe("2026-06-11T18:30:00.000Z"); // 12 Jun IST
    expect(iso(timeframeStart("YEAR", now))).toBe("2026-03-31T18:30:00.000Z"); // 1 Apr IST
    expect(timeframeStart("LIFETIME", now)).toBeNull();
  });
  it("uses the IST date, not the UTC one, around midnight", () => {
    // 1 Jan 2027, 02:00 IST is still 31 Dec in UTC.
    const newYear = new Date("2026-12-31T20:30:00.000Z");
    expect(iso(timeframeStart("MONTH", newYear))).toBe("2026-12-31T18:30:00.000Z"); // 1 Jan 2027 IST
    expect(iso(timeframeStart("QUARTER", newYear))).toBe("2026-12-31T18:30:00.000Z");
  });
  it("puts January to March in the financial year that began the April before", () => {
    expect(iso(timeframeStart("YEAR", new Date("2027-02-15T06:00:00.000Z")))).toBe("2026-03-31T18:30:00.000Z");
    expect(iso(timeframeStart("YEAR", new Date("2027-04-01T06:00:00.000Z")))).toBe("2027-03-31T18:30:00.000Z");
  });
  it("handles six months back across a year boundary", () => {
    expect(iso(timeframeStart("SIX_MONTHS", new Date("2027-03-15T06:00:00.000Z")))).toBe("2026-09-14T18:30:00.000Z");
  });
});

describe("lead list filters", () => {
  it("accepts every filter", () => {
    const r = leadListQuerySchema.safeParse({
      loanType: "LAP", plan: "70-30", kind: "CONFIRMATION", bank: "HDFC Bank Limited", assignedTo: "u1", created: "QUARTER",
    });
    expect(r.success).toBe(true);
  });
  it("rejects unknown values", () => {
    expect(leadListQuerySchema.safeParse({ loanType: "CAR" }).success).toBe(false);
    expect(leadListQuerySchema.safeParse({ created: "LIFETIME" }).success).toBe(false);
    expect(leadListQuerySchema.safeParse({ kind: "OTHER" }).success).toBe(false);
  });
});
