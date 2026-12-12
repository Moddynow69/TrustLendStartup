import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { adminDb, COLLECTIONS, FieldValue } from "@/lib/firebase/admin";
import { getLeadById } from "@/lib/db/leads";
import { BadRequestError, handleApiError } from "@/lib/api-response";
import { adminLeadUpdateSchema } from "@/lib/validations/leads";
import { caseTypeFor, shortLoanLabel } from "@/lib/business/loan-products";

// Reassignment goes through PATCH /api/leads/[id]/assignee, which validates it.

/**
 * Admin-only correction of lead data (bank, loan product). Status,
 * verification and assignee changes go through their dedicated,
 * rule-validated endpoints instead. Changing the loan product may not
 * switch a lead between secured and unsecured once it has entered the
 * stage flow, because the two have different stage sequences.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const admin = await requireRole(req, ["ADMIN"]);
    const body = adminLeadUpdateSchema.parse(await req.json());
    const lead = await getLeadById(params.id); // 404s if missing

    const { note, loan, caseType: chosenCaseType, selectedPlan, ...fields } = body;
    const loanFields: Record<string, unknown> = {};
    if (loan) {
      const caseType = caseTypeFor(loan, chosenCaseType);
      if (caseType !== lead.caseType && lead.status !== "LEAD_SUBMITTED") {
        throw new BadRequestError(
          "This lead is already in the lender stages, so it can't switch between secured and unsecured."
        );
      }
      Object.assign(loanFields, { loan, caseType, productType: shortLoanLabel(loan) });
      // Plans apply to secured leads only: a lead becoming secured needs one.
      if (caseType === "SECURED" && !lead.selectedPlan) {
        if (!selectedPlan) {
          throw new BadRequestError("This lead becomes secured, so it needs a payout plan (selectedPlan).");
        }
        loanFields.selectedPlan = selectedPlan;
      }
    } else if (selectedPlan) {
      throw new BadRequestError("A lead's payout plan is fixed once submitted.");
    }
    const ref = adminDb.collection(COLLECTIONS.leads).doc(params.id);
    const now = FieldValue.serverTimestamp();

    // One batch, so the edit and its timeline note are saved together.
    const batch = adminDb.batch();
    batch.update(ref, { ...fields, ...loanFields, updatedAt: now });
    if (note) {
      batch.set(ref.collection("logs").doc(), {
        status: "ADMIN_NOTE",
        note,
        updatedBy: admin.id,
        timestamp: now,
      });
    }
    await batch.commit();

    const updated = await getLeadById(params.id);
    return NextResponse.json({ lead: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
