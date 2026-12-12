import { NextRequest, NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/auth/session";
import { createLeadSchema, leadListQuerySchema } from "@/lib/validations/leads";
import { caseTypeFor, shortLoanLabel } from "@/lib/business/loan-products";
import { canCreateLead } from "@/lib/business/permissions";
import { createLead, listLeads } from "@/lib/db/leads";
import { handleApiError, BadRequestError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const { searchParams } = new URL(req.url);
    const filters = leadListQuerySchema.parse({
      verificationStatus: searchParams.get("verificationStatus") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      caseType: searchParams.get("caseType") ?? undefined,
      search: searchParams.get("search") ?? undefined,
      cursor: searchParams.get("cursor") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = await listLeads(user, filters);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    if (!canCreateLead(user.role)) {
      throw new AuthError("Only DSA and Partner accounts can create leads", 403);
    }

    const body = createLeadSchema.parse(await req.json());

    if (body.selectedPlan === "PERSONALIZED" && user.personalizedPayoutRate == null) {
      throw new BadRequestError(
        "No personalized payout rate has been set for your account. Ask an admin to configure one, or choose a different plan."
      );
    }

    // The loan type sets the case type (only "Other" uses the chosen one),
    // and the list label is generated, so they can't disagree.
    const { caseType: chosenCaseType, ...rest } = body;
    const lead = await createLead({
      ...rest,
      caseType: caseTypeFor(body.loan, chosenCaseType),
      productType: shortLoanLabel(body.loan),
      createdBy: user.id,
    });
    return NextResponse.json({ lead }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
