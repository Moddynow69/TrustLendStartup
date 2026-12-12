import type { PayoutStatus, Role } from "@/types";

/**
 * Payout statuses (requirements: "change On Hold to Dump/On Hold. Remove
 * Pending"). A payout starts Approved when its lead is disbursed. PAID is
 * final: money has gone out, so it can't be reopened. A payout in
 * Dump/On hold must be released back to Approved before it can be paid.
 */
const PAYOUT_TRANSITIONS: Record<PayoutStatus, PayoutStatus[]> = {
  APPROVED: ["PAID", "HOLD"],
  HOLD: ["APPROVED"],
  PAID: [],
};

/** The status a new payout starts in when the LB team disburses the lead. */
export const INITIAL_PAYOUT_STATUS: PayoutStatus = "APPROVED";

/**
 * The status a new payout starts in, by who disbursed the lead. A partner
 * disbursing their own confirmation enters the lender's commission
 * themselves, so that payout starts in Dump/On hold until an Admin checks
 * and releases it. Disbursals by Admin or Operations start Approved.
 */
export function initialPayoutStatus(disbursedBy: Role): PayoutStatus {
  return disbursedBy === "PARTNER" ? "HOLD" : INITIAL_PAYOUT_STATUS;
}

/** Timeline note for a payout that starts in Dump/On hold for review. */
export const PARTNER_DISBURSAL_HOLD_NOTE =
  "Disbursed by the partner, so held for an Admin to check the commission and release it.";

/** Reads a stored status; "PENDING" (removed) is read as Approved. */
export function normalizePayoutStatus(stored: unknown): PayoutStatus {
  return stored === "PAID" || stored === "HOLD" ? stored : "APPROVED";
}

export function getNextPayoutStatuses(current: PayoutStatus): PayoutStatus[] {
  return PAYOUT_TRANSITIONS[current] ?? [];
}

export function isValidPayoutTransition(current: PayoutStatus, next: PayoutStatus): boolean {
  return getNextPayoutStatuses(current).includes(next);
}

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  APPROVED: "Approved",
  HOLD: "Dump/On hold",
  PAID: "Paid",
};

export const PAYOUT_STATUS_OPTIONS = (["APPROVED", "PAID", "HOLD"] as PayoutStatus[]).map((s) => ({
  value: s,
  label: PAYOUT_STATUS_LABELS[s],
}));
