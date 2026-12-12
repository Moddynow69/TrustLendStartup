import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { fiVisitSchema } from "@/lib/validations/leads";
import { recordFiVisit } from "@/lib/db/leads";
import { handleApiError } from "@/lib/api-response";

/**
 * Records an unsecured lead's residential or office FI visit. Same
 * permission as moving the lead's stages (checked in `recordFiVisit`).
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser(req);
    const body = fiVisitSchema.parse(await req.json());
    const lead = await recordFiVisit(params.id, body.visit, user, {
      occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
      note: body.note,
    });
    return NextResponse.json({ lead });
  } catch (err) {
    return handleApiError(err);
  }
}
