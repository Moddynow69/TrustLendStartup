import { describe, expect, it } from "vitest";
import type { LoanProduct } from "@/types";
import {
  caseTypeFor,
  fullLoanLabel,
  shortLoanLabel,
  validateLoanProduct,
  variantsFor,
} from "@/lib/business/loan-products";

const loan = (p: Partial<LoanProduct>): LoanProduct => ({
  type: "HL",
  property: null,
  variant: null,
  otherDescription: null,
  ...p,
});
const codes = (vs: { code: string }[]) => vs.map((x) => x.code);

describe("catalog matches the agreed list", () => {
  it("offers the same four HL products for residential and commercial", () => {
    const expected = ["PURCHASE", "P_PLUS_C", "HLBT", "HLBT_TOPUP"];
    expect(codes(variantsFor("HL", "RESIDENTIAL"))).toEqual(expected);
    expect(codes(variantsFor("HL", "COMMERCIAL"))).toEqual(expected);
  });

  it("offers Vacant Plot only for residential LAP", () => {
    expect(codes(variantsFor("LAP", "RESIDENTIAL"))).toEqual(["VACANT_PLOT", "LAPBT", "LAPBT_TOPUP", "LAPOD", "LAPDOD"]);
    expect(codes(variantsFor("LAP", "COMMERCIAL"))).toEqual(["LAPBT", "LAPBT_TOPUP", "LAPOD", "LAPDOD"]);
  });

  it("offers PL and BL products without a property split", () => {
    expect(codes(variantsFor("PL", null))).toEqual(["TERM_LOAN", "PLDOD", "PLBT_TOPUP"]);
    expect(codes(variantsFor("BL", null))).toEqual(["TERM_LOAN", "BLOD", "BLDOD"]);
  });
});

describe("case type comes from the loan type", () => {
  it("makes HL and LAP secured and PL and BL unsecured, whatever was chosen", () => {
    expect(caseTypeFor(loan({ type: "HL" }), "UNSECURED")).toBe("SECURED");
    expect(caseTypeFor(loan({ type: "LAP" }), "UNSECURED")).toBe("SECURED");
    expect(caseTypeFor(loan({ type: "PL" }), "SECURED")).toBe("UNSECURED");
    expect(caseTypeFor(loan({ type: "BL" }), "SECURED")).toBe("UNSECURED");
  });

  it("uses the chosen case type for Other", () => {
    expect(caseTypeFor(loan({ type: "OTHER" }), "SECURED")).toBe("SECURED");
    expect(caseTypeFor(loan({ type: "OTHER" }), "UNSECURED")).toBe("UNSECURED");
  });
});

describe("validation", () => {
  it("accepts every product in the catalog", () => {
    for (const [type, property] of [
      ["HL", "RESIDENTIAL"],
      ["HL", "COMMERCIAL"],
      ["LAP", "RESIDENTIAL"],
      ["LAP", "COMMERCIAL"],
      ["PL", null],
      ["BL", null],
    ] as const) {
      for (const v of variantsFor(type, property)) {
        expect(validateLoanProduct(loan({ type, property, variant: v.code }))).toBeNull();
      }
    }
  });

  it("rejects combinations that aren't in the list", () => {
    expect(validateLoanProduct(loan({ type: "LAP", property: "COMMERCIAL", variant: "VACANT_PLOT" }))).toMatch(/commercial LAP/);
    expect(validateLoanProduct(loan({ type: "HL", property: null, variant: "PURCHASE" }))).toMatch(/residential or commercial/);
    expect(validateLoanProduct(loan({ type: "PL", property: "RESIDENTIAL", variant: "TERM_LOAN" }))).toMatch(/aren't split/);
    expect(validateLoanProduct(loan({ type: "BL", variant: "PLDOD" }))).toMatch(/BL product/);
    expect(validateLoanProduct(loan({ type: "HL", property: "RESIDENTIAL", variant: "LAPOD" }))).toMatch(/HL product/);
  });

  it("requires a description and a case type for Other", () => {
    expect(validateLoanProduct(loan({ type: "OTHER", otherDescription: "Gold loan" }), "SECURED")).toBeNull();
    expect(validateLoanProduct(loan({ type: "OTHER", otherDescription: " " }), "SECURED")).toMatch(/Describe/);
    expect(validateLoanProduct(loan({ type: "OTHER", otherDescription: "Gold loan" }), null)).toMatch(/secured or unsecured/);
    expect(validateLoanProduct(loan({ type: "OTHER", otherDescription: "x".repeat(101) }), "SECURED")).toMatch(/under 100/);
  });
});

describe("labels", () => {
  it("builds short and full labels", () => {
    const hl = loan({ type: "HL", property: "RESIDENTIAL", variant: "P_PLUS_C" });
    expect(shortLoanLabel(hl)).toBe("HL · Residential · P+C");
    expect(fullLoanLabel(hl)).toBe("Home Loan (HL) · Residential · P+C (Purchase + Construction)");
    expect(shortLoanLabel(loan({ type: "PL", variant: "PLDOD" }))).toBe("PL · PLDOD");
    expect(shortLoanLabel(loan({ type: "OTHER", otherDescription: " Gold loan " }))).toBe("Other · Gold loan");
  });
});
