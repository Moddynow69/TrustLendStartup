import type { PayoutStatus } from "@/types";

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

/** The status a new payout starts in. */
export const INITIAL_PAYOUT_STATUS: PayoutStatus = "APPROVED";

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
