import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { leadAdminInfoSchema } from "@/lib/validations/leads";
import { getLeadAdminInfo, setLeadAdminInfo } from "@/lib/db/lead-admin-info";
import { handleApiError } from "@/lib/api-response";

/** Admin-only lead information (the code used for the case). */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireRole(req, ["ADMIN"]);
    return NextResponse.json({ info: await getLeadAdminInfo(params.id) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const admin = await requireRole(req, ["ADMIN"]);
    const body = leadAdminInfoSchema.parse(await req.json());
    return NextResponse.json({ info: await setLeadAdminInfo(params.id, body, admin.id) });
  } catch (err) {
    return handleApiError(err);
  }
}
