import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { leadRemarkSchema } from "@/lib/validations/leads";
import { addRemark, listRemarks } from "@/lib/db/remarks";
import { handleApiError } from "@/lib/api-response";

/** Admin-only remarks on the sections of a lead's timeline. */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireRole(req, ["ADMIN"]);
    return NextResponse.json({ remarks: await listRemarks(params.id) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const admin = await requireRole(req, ["ADMIN"]);
    const body = leadRemarkSchema.parse(await req.json());
    const remark = await addRemark(params.id, body, admin);
    return NextResponse.json({ remark }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
