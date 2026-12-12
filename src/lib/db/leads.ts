import "server-only";
import { adminDb, COLLECTIONS, FieldValue } from "@/lib/firebase/admin";
import { Filter } from "firebase-admin/firestore";
import { canUpdateCaseStatus, canViewAllLeads, type Actor } from "@/lib/business/permissions";
import { normalizeRole } from "@/lib/business/roles";
import { AuthError } from "@/lib/auth/session";
import type { FiVisit, Lead, LeadKind, LeadLog, LoanType, LeadStatus, LoanProduct, UserProfile, VerificationStatus, CaseType, PayoutPlan } from "@/types";
import { NotFoundError, BadRequestError } from "@/lib/api-response";
import {
  currentStage,
  EMPTY_FI_VISITS,
  FI_VISIT_LABELS,
  fiVisitLogStatus,
  getInitialStatus,
  isTerminalStatus,
  isValidTransition,
  missingForTransition,
  STATUS_LABELS,
} from "@/lib/business/status-flow";
import { occurredAtProblem } from "@/lib/business/stage-dates";
import { timeframeStart, type Timeframe } from "@/lib/business/timeframes";
import { allowedVerificationColors, verificationRejectsLead } from "@/lib/business/verification";
import { createPayoutInTransaction, payoutCalculationInTransaction } from "@/lib/db/payouts";

const toIso = (v: unknown): string | null =>
  v == null ? null : ((v as { toDate?: () => Date }).toDate?.().toISOString() ?? String(v));

function serializeLead(id: string, data: FirebaseFirestore.DocumentData): Lead {
  return {
    id,
    customerName: data.customerName,
    productType: data.productType,
    loan: data.loan ?? null,
    kind: data.kind === "CONFIRMATION" ? "CONFIRMATION" : "LEAD",
    amount: data.amount,
    bank: data.bank || null,
    caseType: data.caseType,
    verificationStatus: data.verificationStatus ?? null,
    status: data.status,
    rejectionReason: data.rejectionReason ?? null,
    assignedTo: data.assignedTo,
    createdBy: data.createdBy,
    verifiedBy: data.verifiedBy ?? null,
    selectedPlan: data.selectedPlan ?? null,
    sanctionedAmount: typeof data.sanctionedAmount === "number" ? data.sanctionedAmount : null,
    fiVisits: {
      RESIDENTIAL: toIso(data.fiVisits?.RESIDENTIAL),
      OFFICE: toIso(data.fiVisits?.OFFICE),
    },
    stageEnteredAt: toIso(data.stageEnteredAt),
    createdAt: data.createdAt?.toDate?.().toISOString?.() ?? data.createdAt,
    updatedAt: data.updatedAt?.toDate?.().toISOString?.() ?? data.updatedAt,
  };
}

/** New leads are assigned to their creator; an Admin can reassign later. */
export async function createLead(input: {
  customerName: string;
  productType: string;
  loan: LoanProduct;
  amount: number;
  bank: string | null;
  kind: LeadKind;
  caseType: CaseType;
  createdBy: string;
  /** null for unsecured leads. */
  selectedPlan: PayoutPlan | null;
}): Promise<Lead> {
  const ref = adminDb.collection(COLLECTIONS.leads).doc();
  const now = FieldValue.serverTimestamp();

  // One batch, so a lead never exists without its "Lead created" entry.
  const batch = adminDb.batch();
  batch.set(ref, {
    ...input,
    assignedTo: input.createdBy,
    sanctionedAmount: null,
    fiVisits: EMPTY_FI_VISITS,
    stageEnteredAt: null,
    verificationStatus: null,
    status: "LEAD_SUBMITTED",
    rejectionReason: null,
    verifiedBy: null,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(ref.collection("logs").doc(), {
    status: "LEAD_SUBMITTED",
    note: "Lead created",
    updatedBy: input.createdBy,
    timestamp: now,
  });
  await batch.commit();

  const snap = await ref.get();
  return serializeLead(snap.id, snap.data()!);
}

export async function getLeadById(leadId: string): Promise<Lead> {
  const snap = await adminDb.collection(COLLECTIONS.leads).doc(leadId).get();
  if (!snap.exists) throw new NotFoundError("Lead not found");
  return serializeLead(snap.id, snap.data()!);
}

/** Leads a partner can see: ones they created or are assigned to. */
export function mineFilter(userId: string) {
  return Filter.or(Filter.where("createdBy", "==", userId), Filter.where("assignedTo", "==", userId));
}

export interface LeadFilters {
  verificationStatus?: VerificationStatus;
  status?: string;
  caseType?: CaseType;
  search?: string;
  loanType?: LoanType;
  plan?: PayoutPlan;
  kind?: LeadKind;
  bank?: string;
  assignedTo?: string;
  created?: Timeframe;
  cursor?: string;
  limit: number;
}

/**
 * Lists leads scoped by the requesting user's role:
 *  - partners see leads they created or are assigned to (Section 5.4)
 *  - OPERATIONS/ADMIN see all leads, filterable
 * `search` does a simple prefix match on customerName (Firestore has no
 * full-text search; for production-scale search, pair with Algolia/Typesense).
 */
export async function listLeads(user: UserProfile, filters: LeadFilters) {
  let query: FirebaseFirestore.Query = adminDb.collection(COLLECTIONS.leads);

  if (!canViewAllLeads(user.role)) {
    query = query.where(mineFilter(user.id));
  }
  if (filters.verificationStatus) {
    query = query.where("verificationStatus", "==", filters.verificationStatus);
  }
  if (filters.status) {
    query = query.where("status", "==", filters.status);
  }
  // Plans only apply to secured leads (older unsecured leads still carry one).
  let caseType = filters.caseType;
  if (filters.plan) {
    if (caseType === "UNSECURED") return { items: [], nextCursor: null };
    caseType = "SECURED";
    query = query.where("selectedPlan", "==", filters.plan);
  }
  if (caseType) {
    query = query.where("caseType", "==", caseType);
  }
  if (filters.loanType) {
    // Leads from before structured loan types have no loan.type, so they don't match.
    query = query.where("loan.type", "==", filters.loanType);
  }
  if (filters.kind) {
    query = query.where("kind", "==", filters.kind);
  }
  if (filters.bank) {
    query = query.where("bank", "==", filters.bank);
  }
  // Partners already only see their own leads; the assignee filter is for Admin/Operations.
  if (filters.assignedTo && canViewAllLeads(user.role)) {
    query = query.where("assignedTo", "==", filters.assignedTo);
  }
  const createdSince = filters.created ? timeframeStart(filters.created) : null;
  // A name search orders by customerName, and Firestore would need an index
  // per filter combination to also range over createdAt; so with a search,
  // the date is checked here instead (see below).
  const filterDateInMemory = !!createdSince && !!filters.search;
  if (createdSince && !filterDateInMemory) {
    query = query.where("createdAt", ">=", createdSince);
  }
  if (filters.search) {
    query = query
      .orderBy("customerName")
      .startAt(filters.search)
      .endAt(filters.search + "\uf8ff");
  } else {
    query = query.orderBy("createdAt", "desc");
  }

  if (filters.cursor) {
    const cursorSnap = await adminDb.collection(COLLECTIONS.leads).doc(filters.cursor).get();
    if (cursorSnap.exists) query = query.startAfter(cursorSnap);
  }

  if (filterDateInMemory) {
    // Name matches are few, so read a larger batch and keep those created in
    // the timeframe. The cursor is the last lead returned (or read, if none
    // matched), so the next page carries on from there in name order.
    const batch = filters.limit * 5;
    const snap = await query.limit(batch).get();
    const matching = snap.docs.filter((d) => {
      const created = d.get("createdAt")?.toDate?.() as Date | undefined;
      return !!created && created >= createdSince!;
    });
    const pageDocs = matching.slice(0, filters.limit);
    const more = matching.length > filters.limit || snap.docs.length === batch;
    const last = pageDocs[pageDocs.length - 1] ?? snap.docs[snap.docs.length - 1];
    return {
      items: pageDocs.map((d) => serializeLead(d.id, d.data())),
      nextCursor: more && last ? last.id : null,
    };
  }

  // Fetch one extra row: if it exists there's a next page, so the last page
  // never ends with an empty "Next".
  query = query.limit(filters.limit + 1);
  const snap = await query.get();
  const pageDocs = snap.docs.slice(0, filters.limit);
  const items = pageDocs.map((d) => serializeLead(d.id, d.data()));
  const nextCursor = snap.docs.length > filters.limit ? pageDocs[pageDocs.length - 1].id : null;

  return { items, nextCursor };
}

/**
 * Sets a lead's verification colour, in one transaction so the rule check
 * and the write can't interleave with an Admin moving the lead's status.
 * Rules (see lib/business/verification.ts):
 *  - LEAD_SUBMITTED: any colour; GREEN starts the case-type flow.
 *  - In the stage flow: RED rejects the lead (status -> REJECTED, `note`
 *    required as the rejection reason); GREEN is allowed to restore a lead;
 *    YELLOW is refused.
 *  - DISBURSED / REJECTED: refused — the lead is closed.
 */
export async function setVerificationStatus(
  leadId: string,
  verificationStatus: "RED" | "YELLOW" | "GREEN",
  verifiedBy: string,
  note?: string
): Promise<Lead> {
  const ref = adminDb.collection(COLLECTIONS.leads).doc(leadId);

  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new NotFoundError("Lead not found");
    const lead = serializeLead(snap.id, snap.data()!);
    const statusLabel = STATUS_LABELS[lead.status] ?? lead.status;

    if (!allowedVerificationColors(lead.status).includes(verificationStatus)) {
      throw new BadRequestError(
        lead.status === "DISBURSED" || lead.status === "REJECTED"
          ? `This lead is closed (${statusLabel}), so its verification can't be changed.`
          : `A lead already in the lender stages (${statusLabel}) can't be marked Docs pending. ` +
              "Set it to Red to reject it instead."
      );
    }

    const rejects = verificationRejectsLead(lead.status, verificationStatus);
    const reason = note?.trim();
    if (rejects && !reason) {
      throw new BadRequestError(
        `Setting Red on a lead at ${statusLabel} rejects it. Enter the reason for rejection.`
      );
    }

    const now = FieldValue.serverTimestamp();
    const updates: FirebaseFirestore.DocumentData = {
      verificationStatus,
      verifiedBy,
      updatedAt: now,
    };

    // GREEN unlocks the case-type flow; the lead's status advances to that
    // flow's first stage (Section 5.1).
    if (verificationStatus === "GREEN" && lead.status === "LEAD_SUBMITTED") {
      // Green moves the lead to Bank Submission, so the bank must be known.
      if (!lead.bank) {
        throw new BadRequestError(
          "Choose this lead's bank, NBFC or ARC before marking it Green: Green moves it to Bank Submission."
        );
      }
      updates.status = getInitialStatus(lead.caseType);
      updates.stageEnteredAt = now;
    }
    if (rejects) {
      updates.status = "REJECTED";
      updates.rejectionReason = reason;
    }

    tx.update(ref, updates);
    tx.set(ref.collection("logs").doc(), {
      status: `VERIFICATION_${verificationStatus}`,
      note: note || `Verification set to ${verificationStatus}`,
      updatedBy: verifiedBy,
      timestamp: now,
      occurredAt: now,
    });
    if (rejects) {
      tx.set(ref.collection("logs").doc(), {
        status: "REJECTED",
        note: `Rejected at verification (was ${statusLabel}): ${reason}`,
        updatedBy: verifiedBy,
        timestamp: now,
        occurredAt: now,
      });
    }
  });

  const updatedSnap = await ref.get();
  return serializeLead(updatedSnap.id, updatedSnap.data()!);
}

/**
 * Moves a lead to its next case-type stage and, on DISBURSED, creates its
 * payout — all in one Firestore transaction, so a lead can never end up
 * DISBURSED without a payout (e.g. if the PERSONALIZED rate is missing),
 * and two concurrent requests can't both pass the transition check.
 *
 * Section 5.2: the lead must be verification-GREEN, and the transition
 * must follow the strict, in-order flow for its caseType.
 * Section 5.3: moving to DISBURSED requires `commissionRate` (the lender's
 * commission on this case, a 0-1 decimal); the lead's plan then splits that
 * commission and the payout records the DSA/PARTNER's share.
 */
export async function transitionLeadStatus(
  leadId: string,
  nextStatus: LeadStatus,
  user: Actor,
  options: {
    rejectionReason?: string;
    note?: string;
    commissionRate?: number;
    /** Required for FINAL_SANCTION (and DISBURSED if not yet recorded). */
    sanctionedAmount?: number;
    /** When the move actually happened; defaults to now. */
    occurredAt?: Date;
  } = {}
): Promise<Lead> {
  const { rejectionReason, note, commissionRate, sanctionedAmount, occurredAt } = options;
  const updatedBy = user.id;
  const ref = adminDb.collection(COLLECTIONS.leads).doc(leadId);

  await adminDb.runTransaction(async (tx) => {
    // Reads first — Firestore transactions require all reads before writes.
    const snap = await tx.get(ref);
    if (!snap.exists) throw new NotFoundError("Lead not found");
    const lead = serializeLead(snap.id, snap.data()!);

    if (!canUpdateCaseStatus(user, lead)) {
      throw new AuthError("You can't move this lead's stages", 403);
    }
    if (lead.verificationStatus !== "GREEN") {
      throw new BadRequestError(
        "Lead must be verification-GREEN before it can move through case-type stages"
      );
    }
    if (!isValidTransition(lead.caseType, lead.status, nextStatus)) {
      throw new BadRequestError(
        `Cannot move a ${lead.caseType} lead from ${STATUS_LABELS[lead.status] ?? lead.status} to ` +
          `${STATUS_LABELS[nextStatus] ?? nextStatus}. Stages must progress in order and cannot be skipped or reversed.`
      );
    }
    const missing = missingForTransition(lead, nextStatus, { sanctionedAmount, commissionRate });
    if (missing) throw new BadRequestError(missing);
    if (sanctionedAmount != null && nextStatus !== "FINAL_SANCTION" && nextStatus !== "DISBURSED") {
      throw new BadRequestError("The sanctioned amount is entered at Final Sanction.");
    }
    if (nextStatus === "DISBURSED" && sanctionedAmount != null && lead.sanctionedAmount != null) {
      throw new BadRequestError("This lead's sanctioned amount is already recorded.");
    }
    if (occurredAt) {
      const problem = occurredAtProblem(occurredAt, lead);
      if (problem) throw new BadRequestError(problem);
    }
    const finalSanctionedAmount = sanctionedAmount ?? lead.sanctionedAmount;

    if (nextStatus === "DISBURSED") {
      if (finalSanctionedAmount == null) {
        throw new BadRequestError("Enter the sanctioned amount to disburse this lead");
      }
      // The lead's current assignee is paid (and their personalized rate applies).
      // Unsecured leads pay the flat rate; secured leads split the commission by plan.
      const payeeId = lead.assignedTo ?? lead.createdBy;
      const calc = await payoutCalculationInTransaction(
        tx,
        { caseType: lead.caseType, selectedPlan: lead.selectedPlan, payeeId },
        commissionRate
      );
      // Payout before the lead writes: its duplicate check is the last read,
      // and it throws before any write is staged.
      await createPayoutInTransaction(tx, {
        leadId,
        createdBy: lead.createdBy,
        payeeId,
        // Payouts are calculated on the amount the lender sanctioned.
        amount: finalSanctionedAmount,
        calc,
      });
    }

    const now = FieldValue.serverTimestamp();
    const happened = occurredAt ?? now;
    const updates: FirebaseFirestore.DocumentData = {
      status: nextStatus,
      rejectionReason: nextStatus === "REJECTED" ? rejectionReason : null,
      stageEnteredAt: happened,
      updatedAt: now,
    };
    if (sanctionedAmount != null) updates.sanctionedAmount = sanctionedAmount;
    tx.update(ref, updates);
    const label = STATUS_LABELS[nextStatus] ?? nextStatus;
    tx.set(ref.collection("logs").doc(), {
      status: nextStatus,
      note:
        note ||
        (nextStatus === "REJECTED"
          ? `Rejected: ${rejectionReason}`
          : sanctionedAmount != null
          ? `Moved to ${label} (sanctioned ₹${sanctionedAmount.toLocaleString("en-IN")})`
          : `Moved to ${label}`),
      updatedBy,
      timestamp: now,
      occurredAt: happened,
    });
  });

  const updatedSnap = await ref.get();
  return serializeLead(updatedSnap.id, updatedSnap.data()!);
}

/**
 * Records one of an unsecured lead's FI field visits (residential or
 * office). Both are needed before the lead can move on to Underwriting.
 * Same permission as moving the lead's stages; checked in the transaction.
 */
export async function recordFiVisit(
  leadId: string,
  visit: FiVisit,
  user: Actor,
  options: { occurredAt?: Date; note?: string } = {}
): Promise<Lead> {
  const ref = adminDb.collection(COLLECTIONS.leads).doc(leadId);

  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new NotFoundError("Lead not found");
    const lead = serializeLead(snap.id, snap.data()!);

    if (!canUpdateCaseStatus(user, lead)) {
      throw new AuthError("You can't update this lead's stages", 403);
    }
    if (lead.verificationStatus !== "GREEN" || currentStage(lead.status) !== "FI") {
      throw new BadRequestError("Field visits are recorded while the lead is at the FI stage.");
    }
    if (lead.fiVisits[visit]) {
      throw new BadRequestError(`The ${FI_VISIT_LABELS[visit].toLowerCase()} is already recorded.`);
    }
    if (options.occurredAt) {
      const problem = occurredAtProblem(options.occurredAt, lead);
      if (problem) throw new BadRequestError(problem);
    }

    const now = FieldValue.serverTimestamp();
    const happened = options.occurredAt ?? now;
    tx.update(ref, { [`fiVisits.${visit}`]: happened, updatedAt: now });
    tx.set(ref.collection("logs").doc(), {
      status: fiVisitLogStatus(visit),
      note: options.note?.trim() || `${FI_VISIT_LABELS[visit]} done`,
      updatedBy: user.id,
      timestamp: now,
      occurredAt: happened,
    });
  });

  const updatedSnap = await ref.get();
  return serializeLead(updatedSnap.id, updatedSnap.data()!);
}

/**
 * Sets or changes a lead's bank / NBFC / ARC (Admin and Operations: on a
 * normal lead the LB team chooses it). Refused once the lead is closed.
 */
export async function setLeadBank(leadId: string, bank: string, updatedBy: string): Promise<Lead> {
  const ref = adminDb.collection(COLLECTIONS.leads).doc(leadId);

  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new NotFoundError("Lead not found");
    const lead = serializeLead(snap.id, snap.data()!);
    if (isTerminalStatus(lead.status)) {
      throw new BadRequestError(
        `This lead is closed (${STATUS_LABELS[lead.status] ?? lead.status}), so its bank can't be changed.`
      );
    }
    if (lead.bank === bank) return;

    const now = FieldValue.serverTimestamp();
    tx.update(ref, { bank, updatedAt: now });
    tx.set(ref.collection("logs").doc(), {
      status: "BANK_SET",
      note: lead.bank ? `Bank changed from ${lead.bank} to ${bank}` : `Bank set to ${bank}`,
      updatedBy,
      timestamp: now,
      occurredAt: now,
    });
  });

  const updatedSnap = await ref.get();
  return serializeLead(updatedSnap.id, updatedSnap.data()!);
}

/**
 * Reassigns a lead to another partner (Admin only). The new assignee
 * sees the lead alongside its creator, and is paid if it's disbursed while
 * assigned to them. Checked and written in one transaction:
 *  - the lead must still be open (not DISBURSED/REJECTED)
 *  - the assignee must be an active partner
 *  - on the PERSONALIZED plan, the assignee needs a personalized rate,
 *    or disbursal would fail later
 */
export async function reassignLead(
  leadId: string,
  assigneeId: string,
  updatedBy: string,
  note?: string
): Promise<Lead> {
  const ref = adminDb.collection(COLLECTIONS.leads).doc(leadId);

  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new NotFoundError("Lead not found");
    const lead = serializeLead(snap.id, snap.data()!);

    if (isTerminalStatus(lead.status)) {
      throw new BadRequestError(
        `This lead is closed (${STATUS_LABELS[lead.status] ?? lead.status}), so it can't be reassigned.`
      );
    }
    if (lead.assignedTo === assigneeId) {
      throw new BadRequestError("This lead is already assigned to that person.");
    }

    const users = adminDb.collection(COLLECTIONS.users);
    const [toSnap, fromSnap] = await tx.getAll(users.doc(assigneeId), users.doc(lead.assignedTo));
    if (!toSnap.exists) throw new NotFoundError("User not found");
    const to = toSnap.data()!;
    if (normalizeRole(to.role) !== "PARTNER") {
      throw new BadRequestError("Leads can only be assigned to Partner accounts.");
    }
    if (!to.isActive) {
      throw new BadRequestError(`${to.name}'s account is disabled.`);
    }
    if (
      lead.caseType === "SECURED" &&
      lead.selectedPlan === "PERSONALIZED" &&
      typeof to.personalizedPayoutRate !== "number"
    ) {
      throw new BadRequestError(
        `This lead uses the Personalized plan, and ${to.name} has no personalized rate. ` +
          "Set one in User Management first."
      );
    }

    const fromName = fromSnap.exists ? fromSnap.data()!.name : "an unknown user";
    const now = FieldValue.serverTimestamp();
    tx.update(ref, { assignedTo: assigneeId, updatedAt: now });
    tx.set(ref.collection("logs").doc(), {
      status: "REASSIGNED",
      note: `Reassigned from ${fromName} to ${to.name}${note?.trim() ? `: ${note.trim()}` : ""}`,
      updatedBy,
      timestamp: now,
    });
  });

  return getLeadById(leadId);
}

/** Display names for a lead's creator and assignee (null if the user is gone). */
export async function getLeadPeople(lead: Pick<Lead, "createdBy" | "assignedTo">) {
  const users = adminDb.collection(COLLECTIONS.users);
  const [creator, assignee] = await adminDb.getAll(users.doc(lead.createdBy), users.doc(lead.assignedTo));
  return {
    createdByName: creator.exists ? (creator.data()!.name as string) : null,
    assignedToName: assignee.exists ? (assignee.data()!.name as string) : null,
  };
}

export async function getLeadTimeline(leadId: string): Promise<LeadLog[]> {
  const snap = await adminDb
    .collection(COLLECTIONS.leads)
    .doc(leadId)
    .collection("logs")
    .orderBy("timestamp", "asc")
    .get();

  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      status: data.status,
      note: data.note,
      updatedBy: data.updatedBy,
      timestamp: data.timestamp?.toDate?.().toISOString?.() ?? data.timestamp,
      // Entries from before dates could be entered happened when recorded.
      occurredAt: toIso(data.occurredAt) ?? data.timestamp?.toDate?.().toISOString?.() ?? data.timestamp,
    };
  });
}
