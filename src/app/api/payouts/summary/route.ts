import { NextRequest, NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/auth/session";
import { canAccessPayouts } from "@/lib/business/permissions";
import { getPayoutSummary } from "@/lib/db/payouts";
import { handleApiError } from "@/lib/api-response";

/** Payout totals for the Payouts page: Admin sees all, a partner their own. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    if (!canAccessPayouts(user.role)) {
      throw new AuthError("Payouts aren't available for your role", 403);
    }
    return NextResponse.json({ summary: await getPayoutSummary(user) });
  } catch (err) {
    return handleApiError(err);
  }
}
