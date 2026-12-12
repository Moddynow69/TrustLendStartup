import { describe, expect, it } from "vitest";
import { adminLeadUpdateSchema, createLeadSchema } from "@/lib/validations/leads";

const base = {
  customerName: "Amit Verma",
  amount: 1_000_000,
  bank: "HDFC Bank Limited",
  selectedPlan: "70-30",
};

describe("creating a lead", () => {
  it("accepts a catalog product", () => {
    const r = createLeadSchema.safeParse({
      ...base,
      loan: { type: "LAP", property: "RESIDENTIAL", variant: "VACANT_PLOT" },
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.loan).toEqual({ type: "LAP", property: "RESIDENTIAL", variant: "VACANT_PLOT", otherDescription: null });
  });

  it("rejects a product that isn't offered for that property", () => {
    const r = createLeadSchema.safeParse({ ...base, loan: { type: "LAP", property: "COMMERCIAL", variant: "VACANT_PLOT" } });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toMatch(/commercial LAP/);
  });

  it("needs a description and a case type for Other", () => {
    expect(createLeadSchema.safeParse({ ...base, loan: { type: "OTHER", otherDescription: "Gold loan" } }).success).toBe(false);
    expect(
      createLeadSchema.safeParse({ ...base, loan: { type: "OTHER", otherDescription: "Gold loan" }, caseType: "SECURED" }).success
    ).toBe(true);
  });

  it("no longer accepts free-text product types", () => {
    expect(createLeadSchema.safeParse({ ...base, productType: "Home Loan", caseType: "SECURED" }).success).toBe(false);
  });
});

describe("admin correction", () => {
  it("validates a loan change but allows edits without one", () => {
    expect(adminLeadUpdateSchema.safeParse({ bank: "HDFC Bank Limited" }).success).toBe(true);
    expect(adminLeadUpdateSchema.safeParse({ loan: { type: "PL", variant: "TERM_LOAN" } }).success).toBe(true);
    expect(adminLeadUpdateSchema.safeParse({ loan: { type: "PL", variant: "LAPOD" } }).success).toBe(false);
  });
});
