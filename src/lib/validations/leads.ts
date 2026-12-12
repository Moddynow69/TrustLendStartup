import { z } from "zod";
import { isRegisteredLender } from "@/lib/lenders";
import { caseTypeFor, validateLoanProduct } from "@/lib/business/loan-products";
import { newCaseProblem } from "@/lib/business/lead-kinds";

/** A loan product from the catalog (lib/business/loan-products.ts). */
export const loanProductSchema = z.object({
  type: z.enum(["HL", "LAP", "PL", "BL", "OTHER"], { required_error: "Choose a loan type" }),
  property: z.enum(["RESIDENTIAL", "COMMERCIAL"]).nullish().transform((v) => v ?? null),
  variant: z.string().max(40).nullish().transform((v) => v ?? null),
  otherDescription: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .transform((v) => (v ? v : null)),
});

/** Adds the catalog check (and Other's case type) to a schema with `loan` and optional `caseType`. */
function refineLoan(data: { loan: z.infer<typeof loanProductSchema>; caseType?: "SECURED" | "UNSECURED" }, ctx: z.RefinementCtx) {
  const problem = validateLoanProduct(data.loan, data.caseType ?? null);
  if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem, path: ["loan"] });
}

export const createLeadSchema = z
  .object({
    /** LEAD (worked by the LB team) or CONFIRMATION (managed by the partner). */
    kind: z.enum(["LEAD", "CONFIRMATION"]).default("LEAD"),
    customerName: z.string().min(2, "Customer name is required"),
    loan: loanProductSchema,
    amount: z.number().positive("Amount must be greater than zero"),
    /** Optional on a normal lead (the LB team picks it); required on a confirmation. */
    bank: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => v === undefined || isRegisteredLender(v), "Select a bank, NBFC or ARC from the list"),
    /** Only used for "Other" loans; HL/LAP/PL/BL set the case type themselves. */
    caseType: z.enum(["SECURED", "UNSECURED"]).optional(),
    /** Normal secured leads only; confirmations are always Personalized. */
    selectedPlan: z.enum(["50-50", "70-30"]).optional(),
  })
  .superRefine((data, ctx) => {
    refineLoan(data, ctx);
    if (validateLoanProduct(data.loan, data.caseType ?? null)) return;
    const problem = newCaseProblem({
      kind: data.kind,
      caseType: caseTypeFor(data.loan, data.caseType),
      selectedPlan: data.selectedPlan,
      bank: data.bank,
    });
    if (problem) {
      const path = /plan/i.test(problem) ? ["selectedPlan"] : /bank/i.test(problem) ? ["bank"] : ["loan"];
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem, path });
    }
  });

/** Admin/Operations: choose or change a lead's bank / NBFC / ARC. */
export const leadBankSchema = z.object({
  bank: z.string().trim().min(2, "Choose a bank, NBFC or ARC").refine(isRegisteredLender, "Select a bank, NBFC or ARC from the list"),
});

/** Admin-only lead information. */
export const leadAdminInfoSchema = z.object({
  codeUsed: z
    .string()
    .trim()
    .max(100, "Keep the code under 100 characters")
    .transform((v) => (v ? v : null))
    .nullable(),
});

/** Admin correction of lead data; the loan's case type rule is checked in the route. */
export const adminLeadUpdateSchema = z
  .object({
    bank: z
      .string()
      .min(2)
      .refine(isRegisteredLender, "Select a bank, NBFC or ARC from the list")
      .optional(),
    loan: loanProductSchema.optional(),
    caseType: z.enum(["SECURED", "UNSECURED"]).optional(),
    /** Needed when a loan change makes a plan-less (unsecured) lead secured. */
    selectedPlan: z.enum(["50-50", "70-30", "PERSONALIZED"]).optional(),
    note: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.loan) refineLoan({ loan: data.loan, caseType: data.caseType }, ctx);
  });

export const verificationStatusSchema = z.object({
  verificationStatus: z.enum(["RED", "YELLOW", "GREEN"]),
  note: z.string().optional(),
});

/** Lender commission as a percent of the sanctioned amount (e.g. 1.5 for 1.5%). */
export const commissionPercentSchema = z
  .number()
  .gt(0, "Commission rate must be greater than 0%")
  .max(100, "Commission rate can't exceed 100%");

/** Sanctioned amount in rupees, entered at Final Sanction. */
export const sanctionedAmountSchema = z
  .number()
  .positive("Sanctioned amount must be greater than zero")
  .max(1e12, "Sanctioned amount is too large");

/** When a stage or FI visit actually happened (ISO 8601); defaults to now. */
export const occurredAtSchema = z
  .string()
  .datetime({ offset: true, message: "Enter a valid date and time" })
  .optional();

export const leadStatusUpdateSchema = z
  .object({
    status: z.string().min(1),
    rejectionReason: z.string().optional(),
    note: z.string().max(1000).optional(),
    commissionRate: commissionPercentSchema.optional(),
    sanctionedAmount: sanctionedAmountSchema.optional(),
    occurredAt: occurredAtSchema,
  })
  .refine((data) => data.status !== "REJECTED" || !!data.rejectionReason?.trim(), {
    message: "rejectionReason is required when status is REJECTED",
    path: ["rejectionReason"],
  })
  .refine((data) => data.status !== "DISBURSED" || data.commissionRate != null, {
    message: "commissionRate is required when status is DISBURSED",
    path: ["commissionRate"],
  });

export const fiVisitSchema = z.object({
  visit: z.enum(["RESIDENTIAL", "OFFICE"]),
  occurredAt: occurredAtSchema,
  note: z.string().max(1000).optional(),
});

export const leadRemarkSchema = z.object({
  section: z.string().min(1).max(40),
  text: z.string().trim().min(1, "Write a remark").max(1000, "Keep remarks under 1000 characters"),
});

export const reassignLeadSchema = z.object({
  assignedTo: z.string().min(1, "Choose who to assign the lead to"),
  note: z.string().optional(),
});

export const leadListQuerySchema = z.object({
  verificationStatus: z.enum(["RED", "YELLOW", "GREEN"]).optional(),
  status: z.string().optional(),
  caseType: z.enum(["SECURED", "UNSECURED"]).optional(),
  search: z.string().optional(),
  loanType: z.enum(["HL", "LAP", "PL", "BL", "OTHER"]).optional(),
  /** Payout plan; secured leads only. */
  plan: z.enum(["50-50", "70-30", "PERSONALIZED", "90-10"]).optional(),
  kind: z.enum(["LEAD", "CONFIRMATION"]).optional(),
  bank: z.string().trim().min(1).max(300).optional(),
  /** Admin/Operations only. */
  assignedTo: z.string().min(1).max(128).optional(),
  /** Created within a timeframe (Lifetime = no filter). */
  created: z.enum(["MONTH", "QUARTER", "SIX_MONTHS", "YEAR"]).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(20),
});

export type CreateLeadInput = z.infer<typeof createLeadSchema>;
export type VerificationStatusInput = z.infer<typeof verificationStatusSchema>;
export type LeadStatusUpdateInput = z.infer<typeof leadStatusUpdateSchema>;
