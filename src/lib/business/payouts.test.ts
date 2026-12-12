import { describe, expect, it } from "vitest";
import {
  computePayout,
  PAYOUT_PLANS,
  partnerShareLabel,
  payoutTermsLabel,
  resolveAdminShare,
  SELECTABLE_PLANS,
  splitLabel,
  UNSECURED_PAYOUT_RATE,
} from "./payout-plans";
import {
  getNextPayoutStatuses,
  INITIAL_PAYOUT_STATUS,
  initialPayoutStatus,
  normalizePayoutStatus,
  PAYOUT_STATUS_LABELS,
  PAYOUT_STATUS_OPTIONS,
} from "./payout-status";
import { createLeadSchema } from "@/lib/validations/leads";

describe("plans", () => {
  it("70-30 now pays the partner 70%", () => {
    const p = computePayout(1_000_000, { scheme: "PLAN", commissionRate: 0.01, adminShare: resolveAdminShare("70-30", null)! });
    expect(p).toMatchObject({ scheme: "PLAN", baseAmount: 1_000_000, commissionAmount: 10000, payoutRate: 0.7, payoutAmount: 7000 });
  });
  it("50-50 pays half", () => {
    expect(computePayout(2_000_000, { scheme: "PLAN", commissionRate: 0.01, adminShare: 0.5 }).payoutAmount).toBe(10000);
  });
  it("90-10 is retired but still pays leads created on it", () => {
    expect(SELECTABLE_PLANS).not.toContain("90-10");
    expect(PAYOUT_PLANS["90-10"].retired).toBe(true);
    expect(resolveAdminShare("90-10", null)).toBe(0.9);
  });
  it("labels read partner share first", () => {
    expect(splitLabel(0.3)).toBe("70-30");
    expect(splitLabel(0.2)).toBe("80-20");
    expect(payoutTermsLabel({ caseType: "SECURED", selectedPlan: "PERSONALIZED" }, 0.25)).toBe("Personalized (75-25)");
  });
});

describe("unsecured flat payout", () => {
  it("pays 0.25% of the sanctioned amount, with no commission", () => {
    expect(UNSECURED_PAYOUT_RATE).toBe(0.0025);
    expect(computePayout(4_000_000, { scheme: "UNSECURED_FLAT" })).toEqual({
      scheme: "UNSECURED_FLAT",
      baseAmount: 4_000_000,
      commissionRate: null,
      commissionAmount: null,
      payoutRate: 0.0025,
      payoutAmount: 10000,
    });
    expect(computePayout(333_333, { scheme: "UNSECURED_FLAT" }).payoutAmount).toBe(833.33);
  });
  it("is shown as such, whatever plan an old unsecured lead had", () => {
    expect(payoutTermsLabel({ caseType: "UNSECURED", selectedPlan: "90-10" })).toBe("Flat 0.25% of sanctioned amount");
    expect(partnerShareLabel({ scheme: "UNSECURED_FLAT", payoutRate: 0.0025 })).toBe("0.25% of sanctioned amount");
    expect(partnerShareLabel({ scheme: "PLAN", payoutRate: 0.7 })).toBe("70.00% of commission");
  });
});

describe("payout statuses", () => {
  it("start Approved, with Pending gone and Hold shown as Dump/On hold", () => {
    expect(INITIAL_PAYOUT_STATUS).toBe("APPROVED");
    expect(PAYOUT_STATUS_LABELS.HOLD).toBe("Dump/On hold");
    expect(PAYOUT_STATUS_OPTIONS.map((o) => o.value)).toEqual(["APPROVED", "PAID", "HOLD"]);
    expect(normalizePayoutStatus("PENDING")).toBe("APPROVED");
    expect(getNextPayoutStatuses("APPROVED")).toEqual(["PAID", "HOLD"]);
    expect(getNextPayoutStatuses("PAID")).toEqual([]);
  });
});

describe("creating a lead: plans", () => {
  const base = { customerName: "Amit Verma", amount: 1_000_000, bank: "HDFC Bank Limited" };
  it("secured leads need a plan, and 90-10 can't be chosen", () => {
    const hl = { type: "HL", property: "RESIDENTIAL", variant: "PURCHASE" };
    expect(createLeadSchema.safeParse({ ...base, loan: hl }).success).toBe(false);
    expect(createLeadSchema.safeParse({ ...base, loan: hl, selectedPlan: "90-10" }).success).toBe(false);
  });
  it("unsecured leads need no plan", () => {
    expect(createLeadSchema.safeParse({ ...base, loan: { type: "PL", variant: "TERM_LOAN" } }).success).toBe(true);
  });
  it("Other loans follow their chosen case type", () => {
    const other = { type: "OTHER", otherDescription: "Gold loan" };
    expect(createLeadSchema.safeParse({ ...base, loan: other, caseType: "SECURED" }).success).toBe(false);
    expect(createLeadSchema.safeParse({ ...base, loan: other, caseType: "SECURED", selectedPlan: "50-50" }).success).toBe(true);
    expect(createLeadSchema.safeParse({ ...base, loan: other, caseType: "UNSECURED" }).success).toBe(true);
  });
});

describe("who disbursed the lead", () => {
  it("holds payouts a partner disbursed themselves for Admin review", () => {
    expect(initialPayoutStatus("PARTNER")).toBe("HOLD");
    expect(initialPayoutStatus("ADMIN")).toBe("APPROVED");
    expect(initialPayoutStatus("OPERATIONS")).toBe("APPROVED");
    // Releasing it goes back to Approved, from where it can be paid.
    expect(getNextPayoutStatuses("HOLD")).toEqual(["APPROVED"]);
  });
});
