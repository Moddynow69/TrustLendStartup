import { NextRequest, NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/auth/session";
import { canAccessPayouts } from "@/lib/business/permissions";
import { listPayouts } from "@/lib/db/payouts";
import { handleApiError } from "@/lib/api-response";
import { z } from "zod";

const querySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "PAID", "HOLD"]).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    if (!canAccessPayouts(user.role)) {
      throw new AuthError("Payouts aren't available for your role", 403);
    }
    const { searchParams } = new URL(req.url);
    const filters = querySchema.parse({
      status: searchParams.get("status") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = await listPayouts(user, filters);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
