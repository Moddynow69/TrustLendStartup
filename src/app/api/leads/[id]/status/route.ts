import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { leadStatusUpdateSchema } from "@/lib/validations/leads";
import { transitionLeadStatus } from "@/lib/db/leads";
import { handleApiError } from "@/lib/api-response";
import type { LeadStatus } from "@/types";

/**
 * Moves a lead to its next stage. Admin and Operations may move any lead;
 * a partner only their own confirmation cases (canUpdateCaseStatus, checked
 * inside the transaction). Validation, the status update and (on
 * DISBURSED) payout creation all run atomically in `transitionLeadStatus`.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser(req);
    const body = leadStatusUpdateSchema.parse(await req.json());

    const lead = await transitionLeadStatus(params.id, body.status as LeadStatus, user, {
      rejectionReason: body.rejectionReason,
      note: body.note,
      // Collected as a percent; stored as a 0-1 decimal like every other rate.
      commissionRate: body.commissionRate != null ? body.commissionRate / 100 : undefined,
      sanctionedAmount: body.sanctionedAmount,
      occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
    });

    return NextResponse.json({ lead });
  } catch (err) {
    return handleApiError(err);
  }
}
