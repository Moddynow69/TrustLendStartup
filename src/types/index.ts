/** DSA was merged into PARTNER; see lib/business/roles.ts. */
export type Role = "PARTNER" | "OPERATIONS" | "ADMIN";

/**
 * LEAD: a normal lead, worked by the LB team.
 * CONFIRMATION: a Personalized case the partner manages fully themselves,
 * including moving it through its stages.
 */
export type LeadKind = "LEAD" | "CONFIRMATION";

export type VerificationStatus = "RED" | "YELLOW" | "GREEN" | null;

export type CaseType = "SECURED" | "UNSECURED";

export type LoanType = "HL" | "LAP" | "PL" | "BL" | "OTHER";

export type PropertyType = "RESIDENTIAL" | "COMMERCIAL";

/** A lead's loan product, from the catalog in lib/business/loan-products.ts. */
export interface LoanProduct {
  type: LoanType;
  /** HL and LAP only. */
  property: PropertyType | null;
  /** Product code within the type, e.g. "P_PLUS_C" or "LAPOD"; null for OTHER. */
  variant: string | null;
  /** OTHER only: what the loan is. */
  otherDescription: string | null;
}

export type SecuredStatus =
  | "BANK_SUBMITTED"
  | "CREDIT"
  | "SOFT_SANCTION"
  | "TECHNICAL"
  | "LEGAL"
  | "FINAL_SANCTION"
  | "DISBURSED"
  | "REJECTED";

export type UnsecuredStatus =
  | "BANK_SUBMITTED"
  | "CREDIT"
  | "FI"
  | "UNDERWRITING"
  | "FINAL_SANCTION"
  | "DISBURSED"
  | "REJECTED";

/** Stages from the previous flows; see LEGACY_STATUS_MAP in status-flow.ts. */
export type LegacyStatus = "JVR" | "LOGIN" | "SANCTION";

export type LeadStatus = SecuredStatus | UnsecuredStatus | LegacyStatus | "LEAD_SUBMITTED";

/** The two field visits of an unsecured lead's FI stage. */
export type FiVisit = "RESIDENTIAL" | "OFFICE";

/** When each FI visit took place (ISO timestamp), or null if not yet recorded. */
export type FiVisits = Record<FiVisit, string | null>;

/** HOLD is shown as "Dump/On hold". New payouts start APPROVED. */
export type PayoutStatus = "APPROVED" | "PAID" | "HOLD";

/** PLAN: the plan splits the lender's commission (secured leads).
 * UNSECURED_FLAT: a flat 0.25% of the sanctioned amount (unsecured leads). */
export type PayoutScheme = "PLAN" | "UNSECURED_FLAT";

/** Secured leads only. 50-50 / 70-30 are fixed plans (90-10 is retired);
 * PERSONALIZED resolves via the payee's `personalizedPayoutRate`. */
export type PayoutPlan = "50-50" | "70-30" | "90-10" | "PERSONALIZED";

export interface UserProfile {
  id: string; // Firebase Auth UID
  name: string;
  email: string;
  username: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string; // ISO timestamp
  createdBy: string | null;
  /** Custom payout rate (0-1) set by an admin for this user only.
   * null means the personalized plan option is not available to them. */
  personalizedPayoutRate: number | null;
}

export interface Lead {
  id: string;
  customerName: string;
  /** Display label: generated from `loan`, or free text on older leads. */
  productType: string;
  /** Structured product; null on leads created before loan types existed. */
  loan: LoanProduct | null;
  kind: LeadKind;
  amount: number;
  /** null on a normal lead until the LB team chooses the bank. */
  bank: string | null;
  caseType: CaseType;
  verificationStatus: VerificationStatus;
  status: LeadStatus;
  rejectionReason: string | null;
  assignedTo: string;
  createdBy: string;
  verifiedBy: string | null;
  /** Payout plan chosen at lead creation; fixed once submitted. null on
   * unsecured leads, which pay a flat rate. */
  selectedPlan: PayoutPlan | null;
  /** Entered at Final Sanction; payouts are calculated on it. */
  sanctionedAmount: number | null;
  /** Unsecured leads' FI stage. */
  fiVisits: FiVisits;
  /** When the lead entered its current stage (as entered by the user). */
  stageEnteredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadLog {
  id: string;
  status: string;
  note: string;
  updatedBy: string;
  /** When the entry was recorded. */
  timestamp: string;
  /** When it actually happened, as entered by the user; defaults to `timestamp`. */
  occurredAt: string;
}

/** An Admin-only remark on one section of a lead's timeline. */
export interface LeadRemark {
  id: string;
  /** A stage, or "LEAD_SUBMITTED" / "VERIFICATION" / "REJECTED". */
  section: string;
  text: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

/**
 * The partner's payout on a disbursed lead. Rates are 0-1 decimals.
 *  - PLAN (secured): commissionAmount = baseAmount × commissionRate,
 *    payoutAmount = commissionAmount × payoutRate (= 1 − the plan's LB share)
 *  - UNSECURED_FLAT: payoutAmount = baseAmount × payoutRate (0.0025);
 *    no commission is recorded
 */
export interface Payout {
  id: string;
  leadId: string;
  /** The partner being paid: the lead's assignee when it was disbursed. */
  payeeId: string | null;
  scheme: PayoutScheme;
  /** The amount the payout was calculated on (the sanctioned amount); null on older payouts. */
  baseAmount: number | null;
  /** null on payouts created before commission-based payouts existed. */
  commissionRate: number | null;
  commissionAmount: number | null;
  payoutRate: number;
  payoutAmount: number;
  status: PayoutStatus;
  createdAt: string;
}

export interface PayoutLog {
  id: string;
  status: string;
  /** Who made the change; null for system entries (e.g. creation). */
  updatedBy: string | null;
  timestamp: string;
}

/** Role-scoped counts shown on the dashboard (GET /api/dashboard?timeframe=). */
export interface DashboardStats {
  /** The timeframe the lead counts cover; the work queues ignore it. */
  timeframe: "MONTH" | "QUARTER" | "SIX_MONTHS" | "YEAR" | "LIFETIME";
  /** When the timeframe starts (ISO), or null for Lifetime. */
  since: string | null;
  totalLeads: number;
  red: number;
  yellow: number;
  green: number;
  disbursed: number;
  rejected: number;
  /** Approved payouts not yet paid; null for Operations, who have no access to payouts. */
  awaitingPayment: number | null;
  /** Leads with no verification colour yet: shown to Operations instead. */
  awaitingVerification: number | null;
  /** Leads with at least one open "new copy" document request. */
  leadsNeedingNewCopy: number;
}

export type DocumentCategory =
  | "PAN"
  | "ADDRESS_PROOF"
  | "BANK_STATEMENT"
  | "INCOME_PROOF"
  | "PROPERTY_PAPERS"
  | "OTHER";

export type DocumentContentType = "application/pdf" | "image/jpeg" | "image/png";

/** The current file of a lead document (earlier versions are kept server-side). */
export interface DocumentFile {
  name: string;
  contentType: DocumentContentType;
  size: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
}

/** A document slot on a lead: one per checklist category, any number of OTHER. */
export interface LeadDocument {
  id: string;
  leadId: string;
  category: DocumentCategory;
  /** null until the first upload completes. */
  file: DocumentFile | null;
  /** 1 for the first upload, +1 for each replacement. */
  version: number;
  /** Open request (from Operations/Admin) to upload a better copy. */
  newCopyRequest: { by: string; byName: string; at: string } | null;
  commentCount: number;
  createdAt: string;
}

export interface DocumentComment {
  id: string;
  /** null once deleted: the text is removed, the entry stays. */
  body: string | null;
  authorId: string;
  authorName: string;
  authorRole: Role | null;
  requestsNewCopy: boolean;
  /** System notes (new copy uploaded, request resolved, file deleted). */
  system: boolean;
  deletedByName: string | null;
  createdAt: string;
}

export type DocumentActivityAction =
  | "UPLOADED"
  | "REPLACED"
  | "VIEWED"
  | "DELETED"
  | "PURGED"
  | "COPY_REQUESTED"
  | "REQUEST_RESOLVED"
  | "COMMENT_DELETED";

export interface DocumentActivity {
  id: string;
  action: DocumentActivityAction;
  documentId: string;
  category: DocumentCategory;
  userId: string;
  userName: string;
  at: string;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  total?: number;
}

export interface ApiError {
  error: string;
  details?: unknown;
}

/** Role-scoped payout totals for the Payouts page (GET /api/payouts/summary). */
export interface PayoutSummary {
  total: number;
  approved: number;
  hold: number;
  paid: number;
  /** ₹ total of paid payouts ("Total payout received"). */
  paidAmount: number;
  /** ₹ total of approved payouts not yet paid. */
  awaitingAmount: number;
}

/** Admin-only information about a lead (GET/PUT /api/leads/[id]/admin-info). */
export interface LeadAdminInfo {
  /** The code used for the case, for information only. */
  codeUsed: string | null;
  updatedAt: string | null;
}
