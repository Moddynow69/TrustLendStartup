import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { leadBankSchema } from "@/lib/validations/leads";
import { setLeadBank } from "@/lib/db/leads";
import { handleApiError } from "@/lib/api-response";

/**
 * Admin and Operations choose (or change) a lead's bank / NBFC / ARC. On a
 * normal lead the partner may leave it blank for the LB team to pick; it
 * must be set before the lead is marked Green.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireRole(req, ["ADMIN", "OPERATIONS"]);
    const body = leadBankSchema.parse(await req.json());
    const lead = await setLeadBank(params.id, body.bank, user.id);
    return NextResponse.json({ lead });
  } catch (err) {
    return handleApiError(err);
  }
}
