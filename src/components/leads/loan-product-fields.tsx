"use client";

import { Input, Select } from "@/components/ui/form";
import {
  LOAN_TYPES,
  LOAN_TYPE_ORDER,
  PROPERTY_TYPES,
  caseTypeFor,
  needsProperty,
  validateLoanProduct,
  variantsFor,
} from "@/lib/business/loan-products";
import type { CaseType, LoanProduct, LoanType, PropertyType } from "@/types";

/** What the form holds while the user is choosing ("" = not chosen yet). */
export interface LoanFormValue {
  type: LoanType | "";
  property: PropertyType | "";
  variant: string;
  otherDescription: string;
  /** Only asked for "Other". */
  caseType: CaseType | "";
}

export const EMPTY_LOAN_FORM: LoanFormValue = {
  type: "",
  property: "",
  variant: "",
  otherDescription: "",
  caseType: "",
};

/** Builds the request fields, or returns the first problem to show. */
export function loanFromForm(
  value: LoanFormValue,
):
  | { ok: true; loan: LoanProduct; caseType?: CaseType }
  | { ok: false; error: string } {
  if (!value.type) return { ok: false, error: "Choose a loan type." };
  const loan: LoanProduct = {
    type: value.type,
    property: value.property || null,
    variant: value.variant || null,
    otherDescription:
      value.type === "OTHER" ? value.otherDescription.trim() || null : null,
  };
  const caseType = value.caseType || null;
  const problem = validateLoanProduct(loan, caseType);
  if (problem) return { ok: false, error: problem };
  return {
    ok: true,
    loan,
    ...(value.type === "OTHER" && caseType ? { caseType } : {}),
  };
}

/**
 * Loan type → property (HL/LAP) → product, or a description and case type
 * for "Other". Choosing an earlier field clears the ones after it.
 * `securedOnly` (confirmations) offers only secured loans, and "Other"
 * is fixed to secured.
 */
export function LoanProductFields({
  value,
  onChange,
  securedOnly = false,
}: {
  value: LoanFormValue;
  onChange: (value: LoanFormValue) => void;
  securedOnly?: boolean;
}) {
  const set = (patch: Partial<LoanFormValue>) =>
    onChange({ ...value, ...patch });
  const type = value.type || null;
  const showProduct =
    !!type && type !== "OTHER" && (!needsProperty(type) || !!value.property);
  const fixedCaseType =
    type && type !== "OTHER"
      ? caseTypeFor({
          type,
          property: null,
          variant: null,
          otherDescription: null,
        })
      : null;

  return (
    <div className="space-y-4">
      <Select
        label="Loan type"
        value={value.type}
        placeholder="Choose a loan type"
        onChange={(e) => {
          const next = e.target.value as LoanType | "";
          set({
            ...EMPTY_LOAN_FORM,
            type: next,
            caseType: securedOnly && next === "OTHER" ? "SECURED" : "",
          });
        }}
        options={LOAN_TYPE_ORDER.filter(
          (t) => !securedOnly || LOAN_TYPES[t].caseType !== "UNSECURED",
        ).map((t) => ({
          value: t,
          label: LOAN_TYPES[t].label,
        }))}
      />

      {type && needsProperty(type) && (
        <Select
          label="Property"
          value={value.property}
          placeholder="Residential or commercial"
          onChange={(e) =>
            set({ property: e.target.value as PropertyType | "", variant: "" })
          }
          options={(Object.keys(PROPERTY_TYPES) as PropertyType[]).map((p) => ({
            value: p,
            label: PROPERTY_TYPES[p],
          }))}
        />
      )}

      {showProduct && (
        <Select
          label="Product"
          value={value.variant}
          placeholder={`Choose a ${LOAN_TYPES[type!].short} product`}
          onChange={(e) => set({ variant: e.target.value })}
          options={variantsFor(type!, value.property || null).map((v) => ({
            value: v.code,
            label: v.label,
          }))}
        />
      )}

      {type === "OTHER" && (
        <>
          <Input
            label="Specify the loan type"
            placeholder="e.g. Gold loan, Car loan"
            maxLength={100}
            value={value.otherDescription}
            onChange={(e) => set({ otherDescription: e.target.value })}
          />
          {securedOnly ? (
            <p className="text-xs text-ink-500">
              Case type:{" "}
              <span className="font-medium text-ink-700">Secured</span>{" "}
              (confirmations are secured loans).
            </p>
          ) : (
            <Select
              label="Case type"
              value={value.caseType}
              placeholder="Secured or unsecured"
              onChange={(e) =>
                set({ caseType: e.target.value as CaseType | "" })
              }
              options={[
                { value: "SECURED", label: "Secured" },
                { value: "UNSECURED", label: "Unsecured" },
              ]}
            />
          )}
        </>
      )}

      {fixedCaseType && (
        <p className="text-xs text-ink-500">
          Case type:{" "}
          <span className="font-medium text-ink-700">
            {fixedCaseType === "SECURED" ? "Secured" : "Unsecured"}
          </span>
          , set by the loan type.
        </p>
      )}
    </div>
  );
}
