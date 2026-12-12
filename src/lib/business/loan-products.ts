import type { CaseType, LoanProduct, LoanType, PropertyType } from "@/types";

/*
 * The loan products Loan Bandhu handles. HL and LAP are always secured
 * and are split by property (residential/commercial); PL and BL are always
 * unsecured; "Other" is described in free text and its case type is chosen
 * when the lead is created. The form, server validation and labels all
 * read from this one catalog.
 */

export interface Variant {
  code: string;
  /** Short form for lists, e.g. "P+C". */
  short: string;
  /** Full form for forms and the lead page. */
  label: string;
}

const v = (code: string, short: string, label: string = short): Variant => ({ code, short, label });

const HL_VARIANTS: Variant[] = [
  v("PURCHASE", "Purchase"),
  v("P_PLUS_C", "P+C", "P+C (Purchase + Construction)"),
  v("HLBT", "HLBT", "HLBT (Home Loan Balance Transfer)"),
  v("HLBT_TOPUP", "HLBT TopUp", "HLBT TopUp (Home Loan Balance Transfer TopUp)"),
];

const LAP_COMMON: Variant[] = [
  v("LAPBT", "LAPBT", "LAPBT (Loan Against Property Balance Transfer)"),
  v("LAPBT_TOPUP", "LAPBT TopUp", "LAPBT TopUp (Loan Against Property Balance Transfer TopUp)"),
  v("LAPOD", "LAPOD", "LAPOD (Loan Against Property Over Draft)"),
  v("LAPDOD", "LAPDOD", "LAPDOD (Loan Against Property Decreasing Over Draft)"),
];

interface LoanTypeInfo {
  short: string;
  label: string;
  /** null for OTHER: chosen per lead. */
  caseType: CaseType | null;
  /** Products per property type (HL, LAP). */
  byProperty?: Record<PropertyType, Variant[]>;
  /** Products when there's no property split (PL, BL). */
  variants?: Variant[];
}

export const LOAN_TYPES: Record<LoanType, LoanTypeInfo> = {
  HL: {
    short: "HL",
    label: "Home Loan (HL)",
    caseType: "SECURED",
    byProperty: { RESIDENTIAL: HL_VARIANTS, COMMERCIAL: HL_VARIANTS },
  },
  LAP: {
    short: "LAP",
    label: "Loan Against Property (LAP)",
    caseType: "SECURED",
    byProperty: {
      RESIDENTIAL: [v("VACANT_PLOT", "Vacant Plot"), ...LAP_COMMON],
      COMMERCIAL: LAP_COMMON,
    },
  },
  PL: {
    short: "PL",
    label: "Personal Loan (PL)",
    caseType: "UNSECURED",
    variants: [
      v("TERM_LOAN", "Term Loan"),
      v("PLDOD", "PLDOD", "PLDOD (Personal Loan Decreasing Over Draft)"),
      v("PLBT_TOPUP", "PLBT TopUp", "PLBT TopUp (Personal Loan Balance Transfer TopUp)"),
    ],
  },
  BL: {
    short: "BL",
    label: "Business Loan (BL)",
    caseType: "UNSECURED",
    variants: [
      v("TERM_LOAN", "Term Loan"),
      v("BLOD", "BLOD", "BLOD (Business Loan Over Draft)"),
      v("BLDOD", "BLDOD", "BLDOD (Business Loan Decreasing Over Draft)"),
    ],
  },
  OTHER: { short: "Other", label: "Other (specify)", caseType: null },
};

export const LOAN_TYPE_ORDER: LoanType[] = ["HL", "LAP", "PL", "BL", "OTHER"];

export const PROPERTY_TYPES: Record<PropertyType, string> = {
  RESIDENTIAL: "Residential",
  COMMERCIAL: "Commercial",
};

export const needsProperty = (type: LoanType) => !!LOAN_TYPES[type].byProperty;

/** Products available for a loan type (and property, where it applies). */
export function variantsFor(type: LoanType, property: PropertyType | null): Variant[] {
  const info = LOAN_TYPES[type];
  if (info.byProperty) return property ? info.byProperty[property] : [];
  return info.variants ?? [];
}

/**
 * Checks a loan product against the catalog. Returns a user-facing problem
 * or null if it's valid. `otherCaseType` is the case type chosen for OTHER.
 */
export function validateLoanProduct(loan: LoanProduct, otherCaseType?: CaseType | null): string | null {
  const info = LOAN_TYPES[loan.type];
  if (!info) return "Choose a loan type.";

  if (loan.type === "OTHER") {
    const desc = loan.otherDescription?.trim() ?? "";
    if (desc.length < 2) return "Describe the loan type.";
    if (desc.length > 100) return "Keep the loan type description under 100 characters.";
    if (!otherCaseType) return "Choose whether this loan is secured or unsecured.";
    if (loan.property || loan.variant) return "Other loans don't take a property or product option.";
    return null;
  }

  if (loan.otherDescription) return "Only Other loans take a description.";
  if (needsProperty(loan.type)) {
    if (!loan.property || !(loan.property in PROPERTY_TYPES)) return "Choose residential or commercial.";
  } else if (loan.property) {
    return `${info.short} loans aren't split by property type.`;
  }
  const options = variantsFor(loan.type, loan.property);
  if (!loan.variant || !options.some((o) => o.code === loan.variant)) {
    return needsProperty(loan.type)
      ? `Choose a ${PROPERTY_TYPES[loan.property!].toLowerCase()} ${info.short} product.`
      : `Choose a ${info.short} product.`;
  }
  return null;
}

/** The case type a loan product implies (OTHER uses the case type chosen for it). */
export function caseTypeFor(loan: LoanProduct, otherCaseType?: CaseType | null): CaseType {
  return LOAN_TYPES[loan.type].caseType ?? otherCaseType ?? "UNSECURED";
}

function variantOf(loan: LoanProduct): Variant | undefined {
  return variantsFor(loan.type, loan.property).find((o) => o.code === loan.variant);
}

/** Compact label for lists, e.g. "HL · Residential · P+C" or "Other · Gold loan". */
export function shortLoanLabel(loan: LoanProduct): string {
  if (loan.type === "OTHER") return `Other · ${loan.otherDescription?.trim() ?? ""}`;
  return [LOAN_TYPES[loan.type].short, loan.property && PROPERTY_TYPES[loan.property], variantOf(loan)?.short]
    .filter(Boolean)
    .join(" · ");
}

/** Full label for the lead page, e.g. "Home Loan (HL) · Residential · P+C (Purchase + Construction)". */
export function fullLoanLabel(loan: LoanProduct): string {
  if (loan.type === "OTHER") return `Other: ${loan.otherDescription?.trim() ?? ""}`;
  return [LOAN_TYPES[loan.type].label, loan.property && PROPERTY_TYPES[loan.property], variantOf(loan)?.label]
    .filter(Boolean)
    .join(" · ");
}
