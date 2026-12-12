import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { processPayoutSchema } from "@/lib/validations/payouts";
import { createPayoutForLead } from "@/lib/db/payouts";
import { handleApiError } from "@/lib/api-response";

/**
 * Manual/administrative payout creation for a DISBURSED lead that has no
 * payout yet, calculated exactly as at disbursal. `commissionRate` (the
 * lender's commission as a percent) is needed for secured leads only.
 */
export async function POST(req: NextRequest) {
  try {
    await requireRole(req, ["ADMIN"]);
    const body = processPayoutSchema.parse(await req.json());

    const payout = await createPayoutForLead(
      body.leadId,
      body.commissionRate != null ? body.commissionRate / 100 : undefined
    );
    return NextResponse.json({ payout }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
