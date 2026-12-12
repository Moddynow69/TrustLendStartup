import type { CaseType, LeadKind, PayoutPlan } from "@/types";

/*
 * Two ways a partner can submit a case (requirements: "add lead / create
 * lead" and "add confirmation"):
 *
 *  - LEAD: worked by the LB team. Secured leads choose a 50-50 or 70-30
 *    plan; unsecured leads pay a flat rate. The bank / NBFC / ARC is
 *    optional: the LB team picks it if the partner doesn't.
 *  - CONFIRMATION: a Personalized case the partner manages fully
 *    themselves, including moving it through its stages. Always secured
 *    (only secured loans have plans), always on the partner's
 *    Personalized rate, and the bank / NBFC / ARC is mandatory.
 */

export const LEAD_KIND_LABELS: Record<LeadKind, string> = {
  LEAD: "Lead",
  CONFIRMATION: "Confirmation",
};

/** Plans a partner can choose for a normal secured lead. */
export const LEAD_PLANS = ["50-50", "70-30"] as const;
export type LeadPlan = (typeof LEAD_PLANS)[number];

/** The plan a new case is stored with. */
export function planForNewCase(kind: LeadKind, caseType: CaseType, chosen: LeadPlan | null | undefined): PayoutPlan | null {
  if (kind === "CONFIRMATION") return "PERSONALIZED";
  return caseType === "SECURED" ? (chosen ?? null) : null;
}

/**
 * What's wrong with a new case for its kind, or null if it's fine. The
 * partner's Personalized rate is checked separately (it needs their profile).
 */
export function newCaseProblem(input: {
  kind: LeadKind;
  caseType: CaseType;
  selectedPlan?: string | null;
  bank?: string | null;
}): string | null {
  const hasBank = !!input.bank?.trim();
  if (input.kind === "CONFIRMATION") {
    if (input.caseType !== "SECURED") return "Confirmations are for secured loans only.";
    if (!hasBank) return "Choose the bank, NBFC or ARC for this confirmation.";
    return null;
  }
  if (input.caseType === "SECURED") {
    if (!input.selectedPlan) return "Select a payout plan.";
    if (!(LEAD_PLANS as readonly string[]).includes(input.selectedPlan)) {
      return "Choose the 50-50 or 70-30 plan. Personalized cases are added as confirmations.";
    }
  }
  return null;
}
