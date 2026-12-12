import { describe, expect, it } from "vitest";
import {
  currentStage,
  furthestStageReached,
  getFlow,
  getNextValidStatuses,
  missingForTransition,
  STATUS_FILTER_OPTIONS,
  STATUS_LABELS,
  timelineSections,
} from "./status-flow";
import { occurredAtProblem } from "./stage-dates";
import type { FiVisits, LeadStatus } from "@/types";

describe("new stage flows", () => {
  it("secured: Bank Submission → Credit → Soft Sanctioned → Technical → Legal → Final Sanction → Disbursed", () => {
    expect(getFlow("SECURED")).toEqual([
      "BANK_SUBMITTED", "CREDIT", "SOFT_SANCTION", "TECHNICAL", "LEGAL", "FINAL_SANCTION", "DISBURSED",
    ]);
  });
  it("unsecured: Bank Submission → Credit → FI → Underwriting → Final Sanction → Disbursed", () => {
    expect(getFlow("UNSECURED")).toEqual([
      "BANK_SUBMITTED", "CREDIT", "FI", "UNDERWRITING", "FINAL_SANCTION", "DISBURSED",
    ]);
  });
  it("every stage has a label", () => {
    for (const s of [...getFlow("SECURED"), ...getFlow("UNSECURED")]) expect(STATUS_LABELS[s]).toBeTruthy();
  });
  it("filter list has each stage once, in order", () => {
    const values = STATUS_FILTER_OPTIONS.map((o) => o.value);
    expect(values).toEqual([
      "LEAD_SUBMITTED", "BANK_SUBMITTED", "CREDIT", "SOFT_SANCTION", "TECHNICAL", "LEGAL",
      "FI", "UNDERWRITING", "FINAL_SANCTION", "DISBURSED", "REJECTED",
    ]);
  });
  it("timeline sections cover submission, verification, every stage and rejection", () => {
    expect(timelineSections("UNSECURED")).toEqual([
      "LEAD_SUBMITTED", "VERIFICATION", ...getFlow("UNSECURED"), "REJECTED",
    ]);
  });
});

describe("old stages", () => {
  it("map to their new stage", () => {
    expect(currentStage("JVR")).toBe("BANK_SUBMITTED");
    expect(currentStage("LOGIN")).toBe("BANK_SUBMITTED");
    expect(currentStage("SANCTION")).toBe("FINAL_SANCTION");
    expect(currentStage("TECHNICAL")).toBe("TECHNICAL");
  });
  it("can still move on before the migration runs", () => {
    expect(getNextValidStatuses("UNSECURED", "LOGIN" as LeadStatus)).toEqual(["CREDIT", "REJECTED"]);
    expect(getNextValidStatuses("SECURED", "SANCTION" as LeadStatus)).toEqual(["DISBURSED", "REJECTED"]);
  });
  it("old timelines show the stage the lead was really at", () => {
    // Old secured flow went Technical then Credit; it was rejected at Credit.
    expect(furthestStageReached("SECURED", ["VERIFICATION_GREEN", "TECHNICAL", "CREDIT", "REJECTED"])).toBe(1);
    expect(furthestStageReached("UNSECURED", ["VERIFICATION_GREEN", "JVR", "LOGIN", "REJECTED"])).toBe(0);
  });
});

const visits = (residential: boolean, office: boolean): FiVisits => ({
  RESIDENTIAL: residential ? "2026-12-01T10:00:00.000Z" : null,
  OFFICE: office ? "2026-12-02T10:00:00.000Z" : null,
});
const lead = (
  status: LeadStatus,
  fi = visits(false, false),
  sanctionedAmount: number | null = null,
  caseType: "SECURED" | "UNSECURED" = "SECURED"
) => ({
  caseType,
  status,
  fiVisits: fi,
  sanctionedAmount,
});

describe("what a move needs", () => {
  it("leaving FI needs both field visits", () => {
    expect(missingForTransition(lead("FI"), "UNDERWRITING", {})).toMatch(/residential visit and office visit/);
    expect(missingForTransition(lead("FI", visits(true, false)), "UNDERWRITING", {})).toMatch(/office visit/);
    expect(missingForTransition(lead("FI", visits(true, true)), "UNDERWRITING", {})).toBeNull();
  });
  it("rejecting never needs anything", () => {
    expect(missingForTransition(lead("FI"), "REJECTED", {})).toBeNull();
  });
  it("Final Sanction needs the sanctioned amount", () => {
    expect(missingForTransition(lead("LEGAL"), "FINAL_SANCTION", {})).toMatch(/sanctioned amount/);
    expect(missingForTransition(lead("LEGAL"), "FINAL_SANCTION", { sanctionedAmount: 5e6 })).toBeNull();
  });
  it("Disbursed needs a sanctioned amount and the commission", () => {
    expect(missingForTransition(lead("FINAL_SANCTION"), "DISBURSED", { commissionRate: 0.01 })).toMatch(/sanctioned amount/);
    expect(missingForTransition(lead("FINAL_SANCTION", undefined, 5e6), "DISBURSED", {})).toMatch(/commission/);
    expect(missingForTransition(lead("FINAL_SANCTION", undefined, 5e6), "DISBURSED", { commissionRate: 0.01 })).toBeNull();
    // Unsecured leads pay a flat rate, so no commission is needed.
    expect(missingForTransition(lead("FINAL_SANCTION", undefined, 5e6, "UNSECURED"), "DISBURSED", {})).toBeNull();
    // Leads that reached Final Sanction before the amount existed enter it at disbursal.
    expect(
      missingForTransition(lead("SANCTION" as LeadStatus), "DISBURSED", { sanctionedAmount: 5e6, commissionRate: 0.01 })
    ).toBeNull();
  });
});

describe("stage dates", () => {
  const bounds = {
    createdAt: "2026-12-01T00:00:00.000Z",
    stageEnteredAt: "2026-12-05T00:00:00.000Z",
    now: new Date("2026-12-10T00:00:00.000Z"),
  };
  it("accepts a date between the current stage and now", () => {
    expect(occurredAtProblem(new Date("2026-12-07T00:00:00.000Z"), bounds)).toBeNull();
  });
  it("refuses the future (beyond a few minutes of clock skew)", () => {
    expect(occurredAtProblem(new Date("2026-12-10T00:03:00.000Z"), bounds)).toBeNull();
    expect(occurredAtProblem(new Date("2026-12-11T00:00:00.000Z"), bounds)).toMatch(/future/);
  });
  it("refuses dates before the lead or its current stage", () => {
    expect(occurredAtProblem(new Date("2026-11-30T00:00:00.000Z"), bounds)).toMatch(/created/);
    expect(occurredAtProblem(new Date("2026-12-03T00:00:00.000Z"), bounds)).toMatch(/current stage/);
    expect(occurredAtProblem(new Date("2026-12-03T00:00:00.000Z"), { ...bounds, stageEnteredAt: null })).toBeNull();
  });
  it("shows times in IST", () => {
    // 2026-12-05T00:00Z is 5:30 am in India.
    expect(occurredAtProblem(new Date("2026-12-03T00:00:00.000Z"), bounds)).toMatch(/5:30\s?am/i);
  });
  it("refuses invalid dates", () => {
    expect(occurredAtProblem(new Date("nope"), bounds)).toMatch(/valid/);
  });
});
