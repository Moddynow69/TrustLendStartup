import type { CaseType, PayoutPlan, PayoutScheme } from "@/types";

/*
 * Payout plans (requirements: "Updated Terms", linked doc). Plans apply to
 * SECURED leads only; unsecured leads pay a flat rate (below).
 *
 *   50-50        Full work handled by the LB team.            Partner 50%
 *   70-30        Customer handled by the lead generator,      Partner 70%
 *                bank handled by the LB team.
 *   Personalized Fully managed by the customer or the lead    Rate set per
 *                generator.                                    partner
 *
 * Names read partner share first ("70-30" = partner 70%, LB 30%). `rate`
 * is stored as the LB (admin) share of the lender's commission, as it
 * always has been, so `personalizedPayoutRate` keeps its meaning.
 *
 * 90-10 is retired: it can't be chosen for new leads, but leads created on
 * it keep it (LB 90%, partner 10%).
 */

export type FixedPlan = Exclude<PayoutPlan, "PERSONALIZED">;

export const PAYOUT_PLANS: Record<
  FixedPlan,
  { label: string; rate: number; description: string; termsUrl: string; retired?: boolean }
> = {
  "50-50": {
    label: "50-50",
    rate: 0.5,
    description: "Full work handled by the LB team. You get 50% of the commission.",
    termsUrl: "/terms/50-50",
  },
  "70-30": {
    label: "70-30",
    rate: 0.3,
    description: "You handle the customer; the LB team handles the bank. You get 70% of the commission.",
    termsUrl: "/terms/70-30",
  },
  "90-10": {
    label: "90-10 (retired)",
    rate: 0.9,
    description: "No longer offered; kept for leads created on it.",
    termsUrl: "/terms/90-10",
    retired: true,
  },
};

export const PERSONALIZED_PLAN = {
  label: "Personalized",
  description: "Fully managed by you or the customer, at a rate set for you by an admin.",
  termsUrl: "/terms/personalized",
};

/** Plans a partner can choose for a new secured lead. Personalized cases
 * are added as confirmations instead (lib/business/lead-kinds.ts). */
export type SelectablePlan = "50-50" | "70-30";
export const SELECTABLE_PLANS: SelectablePlan[] = ["50-50", "70-30"];

/** Every plan a lead can have (including retired ones), e.g. for terms pages. */
export const ALL_PAYOUT_PLANS: PayoutPlan[] = ["50-50", "70-30", "90-10", "PERSONALIZED"];

/** Unsecured leads: a flat 0.25% of the sanctioned amount to the partner. */
export const UNSECURED_PAYOUT_RATE = 0.0025;

/** "partner-LB" split for an LB (admin) share, e.g. 0.65 → "35-65". */
export function splitLabel(adminShare: number): string {
  const lb = Math.round(adminShare * 100);
  return `${100 - lb}-${lb}`;
}

/** How a lead's payout is worked out, for display. */
export function payoutTermsLabel(
  lead: { caseType: CaseType; selectedPlan: PayoutPlan | null },
  personalizedAdminShare?: number | null
): string {
  if (lead.caseType === "UNSECURED") return "Flat 0.25% of sanctioned amount";
  if (!lead.selectedPlan) return "—";
  if (lead.selectedPlan === "PERSONALIZED") {
    return personalizedAdminShare != null
      ? `${PERSONALIZED_PLAN.label} (${splitLabel(personalizedAdminShare)})`
      : PERSONALIZED_PLAN.label;
  }
  return PAYOUT_PLANS[lead.selectedPlan].label;
}

/**
 * Resolves the admin's share of the commission (0-1) for a plan. For
 * PERSONALIZED, the caller must supply the payee's `personalizedPayoutRate`
 * (also an admin share, e.g. 0.65); returns null if they have none, which
 * callers should treat as an error.
 */
export function resolveAdminShare(
  plan: PayoutPlan,
  personalizedPayoutRate: number | null | undefined
): number | null {
  if (plan === "PERSONALIZED") {
    return typeof personalizedPayoutRate === "number" ? personalizedPayoutRate : null;
  }
  return PAYOUT_PLANS[plan].rate;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Secured payout math. The lender pays a commission on the sanctioned
 * amount (`commissionRate`, a 0-1 decimal entered at disbursal); the plan
 * splits that commission between LB and the partner. The payout record is
 * the partner's share:
 *
 *   commissionAmount = amount × commissionRate
 *   payoutRate       = 1 − adminShare
 *   payoutAmount     = commissionAmount × payoutRate
 */
export function calculatePayout(amount: number, commissionRate: number, adminShare: number) {
  const commissionAmount = round2(amount * commissionRate);
  // Rounded to 4 dp so e.g. 1 − 0.7 is stored as 0.3, not 0.30000000000000004.
  const payoutRate = Math.round((1 - adminShare) * 10000) / 10000;
  return { commissionAmount, payoutRate, payoutAmount: round2(commissionAmount * payoutRate) };
}

export type PayoutCalculation =
  | { scheme: "PLAN"; commissionRate: number; adminShare: number }
  | { scheme: "UNSECURED_FLAT" };

/**
 * The fields of a payout record, for either scheme. `payoutRate` is the
 * partner's share of the commission on PLAN payouts, and the share of the
 * sanctioned amount (0.0025) on UNSECURED_FLAT payouts.
 */
export function computePayout(
  amount: number,
  calc: PayoutCalculation
): {
  scheme: PayoutScheme;
  baseAmount: number;
  commissionRate: number | null;
  commissionAmount: number | null;
  payoutRate: number;
  payoutAmount: number;
} {
  if (calc.scheme === "UNSECURED_FLAT") {
    return {
      scheme: "UNSECURED_FLAT",
      baseAmount: amount,
      commissionRate: null,
      commissionAmount: null,
      payoutRate: UNSECURED_PAYOUT_RATE,
      payoutAmount: round2(amount * UNSECURED_PAYOUT_RATE),
    };
  }
  return {
    scheme: "PLAN",
    baseAmount: amount,
    commissionRate: calc.commissionRate,
    ...calculatePayout(amount, calc.commissionRate, calc.adminShare),
  };
}

/** The partner's share as shown on payout screens. */
export function partnerShareLabel(payout: { scheme: PayoutScheme; payoutRate: number }): string {
  return payout.scheme === "UNSECURED_FLAT"
    ? `${(payout.payoutRate * 100).toFixed(2)}% of sanctioned amount`
    : `${(payout.payoutRate * 100).toFixed(2)}% of commission`;
}
