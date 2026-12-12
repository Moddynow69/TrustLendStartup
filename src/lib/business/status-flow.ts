import type { CaseType, FiVisit, FiVisits, LeadStatus } from "@/types";

/*
 * Stage flows (requirements: "Unsecured Loan process", linked doc):
 *
 *   Secured:   Bank Submission → Credit → Soft Sanctioned → Technical →
 *              Legal → Final Sanction → Disbursed
 *   Unsecured: Bank Submission → Credit → FI (residential + office visit) →
 *              Underwriting → Final Sanction → Disbursed
 *
 * "REJECTED" is intentionally excluded from these arrays because it is
 * reachable from ANY active stage, not just the previous one in sequence.
 */
export const SECURED_FLOW: LeadStatus[] = [
  "BANK_SUBMITTED",
  "CREDIT",
  "SOFT_SANCTION",
  "TECHNICAL",
  "LEGAL",
  "FINAL_SANCTION",
  "DISBURSED",
];

export const UNSECURED_FLOW: LeadStatus[] = [
  "BANK_SUBMITTED",
  "CREDIT",
  "FI",
  "UNDERWRITING",
  "FINAL_SANCTION",
  "DISBURSED",
];

/**
 * Stages from the previous flows that no longer exist, and the stage each
 * maps to. Leads are migrated by scripts/migrate-stage-flows.js; until then
 * (and in old timeline entries) these are read as their new stage.
 */
export const LEGACY_STATUS_MAP: Record<string, LeadStatus> = {
  JVR: "BANK_SUBMITTED",
  LOGIN: "BANK_SUBMITTED",
  SANCTION: "FINAL_SANCTION",
};

/** The current-flow stage a stored status stands for. */
export function currentStage(status: string): LeadStatus {
  return LEGACY_STATUS_MAP[status] ?? (status as LeadStatus);
}

export function getFlow(caseType: CaseType): LeadStatus[] {
  return caseType === "SECURED" ? SECURED_FLOW : UNSECURED_FLOW;
}

/** The status a freshly-GREEN-verified lead should start at for its case type. */
export function getInitialStatus(caseType: CaseType): LeadStatus {
  return getFlow(caseType)[0];
}

/**
 * Returns the set of statuses that `status` in the given caseType may legally
 * move to next: the single next stage in order, plus REJECTED (always allowed
 * from any active, non-terminal stage). DISBURSED and REJECTED are terminal.
 */
export function getNextValidStatuses(caseType: CaseType, currentStatus: LeadStatus): LeadStatus[] {
  if (isTerminalStatus(currentStatus)) return [];
  const flow = getFlow(caseType);
  const idx = flow.indexOf(currentStage(currentStatus));
  if (idx === -1) return [];
  const next: LeadStatus[] = ["REJECTED"];
  if (idx + 1 < flow.length) next.unshift(flow[idx + 1]);
  return next;
}

/**
 * Validates a proposed status transition: stages progress strictly in
 * order (no skipping, no going back); REJECTED is allowed from any active
 * stage.
 */
export function isValidTransition(
  caseType: CaseType,
  currentStatus: LeadStatus,
  nextStatus: LeadStatus
): boolean {
  return getNextValidStatuses(caseType, currentStatus).includes(nextStatus);
}

export const FI_VISITS: FiVisit[] = ["RESIDENTIAL", "OFFICE"];

export const FI_VISIT_LABELS: Record<FiVisit, string> = {
  RESIDENTIAL: "Residential visit",
  OFFICE: "Office visit",
};

/** Timeline log status for a recorded FI visit. */
export const fiVisitLogStatus = (visit: FiVisit) => `FI_${visit}_VISIT`;

export const EMPTY_FI_VISITS: FiVisits = { RESIDENTIAL: null, OFFICE: null };

/**
 * What a move needs beyond being in order, or null if nothing is missing:
 *  - leaving FI (to Underwriting) needs both field visits recorded
 *  - Final Sanction needs the sanctioned amount
 *  - Disbursed needs a sanctioned amount (already on the lead, or entered
 *    now for leads that reached Final Sanction before it was recorded)
 *    and, for secured leads, the lender's commission (unsecured leads pay
 *    a flat 0.25% of the sanctioned amount)
 * REJECTED never needs these.
 */
export function missingForTransition(
  lead: { caseType: CaseType; status: LeadStatus; fiVisits: FiVisits; sanctionedAmount: number | null },
  nextStatus: LeadStatus,
  input: { sanctionedAmount?: number; commissionRate?: number }
): string | null {
  if (nextStatus === "REJECTED") return null;
  if (currentStage(lead.status) === "FI") {
    const pending = FI_VISITS.filter((v) => !lead.fiVisits[v]);
    if (pending.length) {
      return `Record the ${pending.map((v) => FI_VISIT_LABELS[v].toLowerCase()).join(" and ")} before moving on from FI.`;
    }
  }
  if (nextStatus === "FINAL_SANCTION" && input.sanctionedAmount == null) {
    return "Enter the sanctioned amount to move to Final Sanction.";
  }
  if (nextStatus === "DISBURSED") {
    if (lead.sanctionedAmount == null && input.sanctionedAmount == null) {
      return "Enter the sanctioned amount to disburse this lead.";
    }
    if (lead.caseType === "SECURED" && input.commissionRate == null) {
      return "Enter the lender's commission rate to disburse this lead.";
    }
  }
  return null;
}

/** Statuses that are timeline sections a remark can be attached to. */
export function timelineSections(caseType: CaseType): string[] {
  return ["LEAD_SUBMITTED", "VERIFICATION", ...getFlow(caseType), "REJECTED"];
}

/**
 * Index (in the case type's flow) of the stage a rejected lead had reached,
 * from the statuses in its timeline logs, or -1 if it never entered the
 * flow. This is the last stage logged (old stage names mapped to new ones),
 * so leads from the previous flows show the stage they were actually at.
 * Entering the flow is logged as VERIFICATION_GREEN rather than as the
 * first stage, so that counts as reaching stage 0.
 */
export function furthestStageReached(caseType: CaseType, logStatuses: string[]): number {
  const flow = getFlow(caseType);
  let reached = -1;
  for (const status of logStatuses) {
    const idx = flow.indexOf(currentStage(status));
    if (idx !== -1) reached = idx;
    else if (status === "VERIFICATION_GREEN" && reached === -1) reached = 0;
  }
  return reached;
}

export function isTerminalStatus(status: LeadStatus): boolean {
  return status === "DISBURSED" || status === "REJECTED";
}

/** Human-readable labels for timeline rendering. */
export const STATUS_LABELS: Record<string, string> = {
  LEAD_SUBMITTED: "Lead Submitted",
  VERIFICATION: "Verification",
  BANK_SUBMITTED: "Bank Submission",
  CREDIT: "Credit",
  SOFT_SANCTION: "Soft Sanctioned",
  TECHNICAL: "Technical",
  LEGAL: "Legal",
  FI: "FI (Field Investigation)",
  UNDERWRITING: "Underwriting",
  FINAL_SANCTION: "Final Sanction",
  DISBURSED: "Disbursed",
  REJECTED: "Rejected",
  // Previous flows: still shown for old timeline entries.
  JVR: "JVR",
  LOGIN: "Log In",
  SANCTION: "Sanction",
};

/** Status filter options for lead lists: both flows, in order, no duplicates. */
export const STATUS_FILTER_OPTIONS: { value: string; label: string }[] = [
  "LEAD_SUBMITTED",
  ...new Set([...SECURED_FLOW.slice(0, -2), ...UNSECURED_FLOW.slice(2, -2)]),
  "FINAL_SANCTION",
  "DISBURSED",
  "REJECTED",
].map((s) => ({ value: s, label: STATUS_LABELS[s] }));
