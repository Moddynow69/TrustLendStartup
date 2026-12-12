import { describe, expect, it } from "vitest";
import { newCaseProblem, planForNewCase } from "./lead-kinds";
import { SELECTABLE_PLANS } from "./payout-plans";
import { createLeadSchema, leadAdminInfoSchema, leadBankSchema } from "@/lib/validations/leads";

const base = { customerName: "Amit Verma", amount: 1_000_000 };
const hl = { type: "HL", property: "RESIDENTIAL", variant: "PURCHASE" };
const pl = { type: "PL", variant: "TERM_LOAN" };
const bank = "HDFC Bank Limited";

describe("normal leads", () => {
  it("don't need a bank: the LB team picks it", () => {
    expect(newCaseProblem({ kind: "LEAD", caseType: "SECURED", selectedPlan: "50-50" })).toBeNull();
    const r = createLeadSchema.safeParse({ ...base, loan: hl, selectedPlan: "70-30" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.kind).toBe("LEAD");
      expect(r.data.bank).toBeUndefined();
    }
    // A blank bank is treated as not chosen.
    expect(createLeadSchema.safeParse({ ...base, loan: hl, selectedPlan: "70-30", bank: "  " }).success).toBe(true);
  });
  it("still reject a bank that isn't on the list", () => {
    expect(createLeadSchema.safeParse({ ...base, loan: hl, selectedPlan: "70-30", bank: "Not A Bank" }).success).toBe(false);
  });
  it("choose 50-50 or 70-30 when secured; Personalized is for confirmations", () => {
    expect(SELECTABLE_PLANS).toEqual(["50-50", "70-30"]);
    expect(newCaseProblem({ kind: "LEAD", caseType: "SECURED" })).toMatch(/plan/);
    expect(newCaseProblem({ kind: "LEAD", caseType: "SECURED", selectedPlan: "PERSONALIZED" })).toMatch(/confirmations/);
    expect(createLeadSchema.safeParse({ ...base, loan: hl, selectedPlan: "PERSONALIZED" }).success).toBe(false);
  });
  it("need no plan when unsecured", () => {
    expect(createLeadSchema.safeParse({ ...base, loan: pl }).success).toBe(true);
    expect(planForNewCase("LEAD", "UNSECURED", "50-50")).toBeNull();
    expect(planForNewCase("LEAD", "SECURED", "70-30")).toBe("70-30");
  });
});

describe("confirmations", () => {
  it("are secured, Personalized, and need a bank", () => {
    expect(planForNewCase("CONFIRMATION", "SECURED", undefined)).toBe("PERSONALIZED");
    expect(newCaseProblem({ kind: "CONFIRMATION", caseType: "UNSECURED", bank })).toMatch(/secured/);
    expect(newCaseProblem({ kind: "CONFIRMATION", caseType: "SECURED" })).toMatch(/bank/);
    expect(newCaseProblem({ kind: "CONFIRMATION", caseType: "SECURED", bank })).toBeNull();
  });
  it("are validated the same way by the API schema", () => {
    expect(createLeadSchema.safeParse({ ...base, kind: "CONFIRMATION", loan: hl, bank }).success).toBe(true);
    expect(createLeadSchema.safeParse({ ...base, kind: "CONFIRMATION", loan: hl }).success).toBe(false);
    expect(createLeadSchema.safeParse({ ...base, kind: "CONFIRMATION", loan: pl, bank }).success).toBe(false);
    const other = { type: "OTHER", otherDescription: "Gold loan" };
    expect(createLeadSchema.safeParse({ ...base, kind: "CONFIRMATION", loan: other, caseType: "SECURED", bank }).success).toBe(true);
  });
});

describe("bank and code used", () => {
  it("the LB team sets a listed bank", () => {
    expect(leadBankSchema.safeParse({ bank }).success).toBe(true);
    expect(leadBankSchema.safeParse({ bank: "" }).success).toBe(false);
  });
  it("code used is optional text, blank clears it", () => {
    expect(leadAdminInfoSchema.parse({ codeUsed: " HDFC-1234 " })).toEqual({ codeUsed: "HDFC-1234" });
    expect(leadAdminInfoSchema.parse({ codeUsed: "" })).toEqual({ codeUsed: null });
    expect(leadAdminInfoSchema.parse({ codeUsed: null })).toEqual({ codeUsed: null });
    expect(leadAdminInfoSchema.safeParse({ codeUsed: "x".repeat(101) }).success).toBe(false);
  });
});
