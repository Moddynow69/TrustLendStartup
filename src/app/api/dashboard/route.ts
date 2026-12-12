import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { getDashboardStats } from "@/lib/db/dashboard";
import { handleApiError } from "@/lib/api-response";
import { TIMEFRAME_VALUES } from "@/lib/business/timeframes";
import { z } from "zod";

const querySchema = z.object({ timeframe: z.enum(TIMEFRAME_VALUES).default("LIFETIME") });

/** Exact, role-scoped dashboard counts (see lib/db/dashboard.ts). */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { timeframe } = querySchema.parse({
      timeframe: new URL(req.url).searchParams.get("timeframe") ?? undefined,
    });
    const stats = await getDashboardStats(user, timeframe);
    return NextResponse.json({ stats });
  } catch (err) {
    return handleApiError(err);
  }
}
