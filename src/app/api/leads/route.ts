import { NextRequest, NextResponse } from "next/server";
import { requireUser, AuthError } from "@/lib/auth/session";
import { createLeadSchema, leadListQuerySchema } from "@/lib/validations/leads";
import { caseTypeFor, shortLoanLabel } from "@/lib/business/loan-products";
import { canCreateLead } from "@/lib/business/permissions";
import { planForNewCase } from "@/lib/business/lead-kinds";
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
      loanType: searchParams.get("loanType") ?? undefined,
      plan: searchParams.get("plan") ?? undefined,
      kind: searchParams.get("kind") ?? undefined,
      bank: searchParams.get("bank") ?? undefined,
      assignedTo: searchParams.get("assignedTo") ?? undefined,
      created: searchParams.get("created") ?? undefined,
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
      throw new AuthError("Only Partner accounts can create leads", 403);
    }

    const body = createLeadSchema.parse(await req.json());

    // The loan type sets the case type (only "Other" uses the chosen one),
    // and the list label is generated, so they can't disagree.
    const { caseType: chosenCaseType, selectedPlan, bank, kind, ...rest } = body;
    const caseType = caseTypeFor(body.loan, chosenCaseType);
    // Confirmations are Personalized; normal secured leads use their chosen
    // plan; unsecured leads pay a flat rate (lib/business/lead-kinds.ts).
    const plan = planForNewCase(kind, caseType, selectedPlan);

    if (kind === "CONFIRMATION" && user.personalizedPayoutRate == null) {
      throw new BadRequestError(
        "Confirmations use your Personalized rate, and an admin hasn't set one for your account yet. Ask an admin to set it."
      );
    }

    const lead = await createLead({
      ...rest,
      kind,
      bank: bank ?? null,
      selectedPlan: plan,
      caseType,
      productType: shortLoanLabel(body.loan),
      createdBy: user.id,
    });
    return NextResponse.json({ lead }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
