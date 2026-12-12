"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/form";
import { LenderCombobox } from "@/components/ui/lender-combobox";
import { PayoutPlanSelect, TermsLink } from "@/components/leads/payout-plan-select";
import {
  EMPTY_LOAN_FORM,
  LoanProductFields,
  loanFromForm,
  type LoanFormValue,
} from "@/components/leads/loan-product-fields";
import { Button } from "@/components/ui/button";
import { useCreateLead } from "@/hooks/use-leads";
import { useAuth } from "@/hooks/use-auth";
import { ApiClientError } from "@/lib/api-client";
import { caseTypeFor, LOAN_TYPES } from "@/lib/business/loan-products";
import { newCaseProblem } from "@/lib/business/lead-kinds";
import { PERSONALIZED_PLAN, splitLabel, type SelectablePlan } from "@/lib/business/payout-plans";
import type { CaseType, LeadKind } from "@/types";

/**
 * Adds a normal lead (worked by the LB team) or a confirmation (a
 * Personalized case the partner manages). See lib/business/lead-kinds.ts.
 */
export function AddLeadModal({
  open,
  onClose,
  kind = "LEAD",
}: {
  open: boolean;
  onClose: () => void;
  kind?: LeadKind;
}) {
  const { user } = useAuth();
  const createLead = useCreateLead();
  const isConfirmation = kind === "CONFIRMATION";

  const [form, setForm] = useState({ customerName: "", amount: "", bank: "" });
  const [loanForm, setLoanForm] = useState<LoanFormValue>(EMPTY_LOAN_FORM);
  const [selectedPlan, setSelectedPlan] = useState<SelectablePlan | "">("");
  const [error, setError] = useState<string | null>(null);

  // Plans apply to secured loans only; known as soon as the loan type is picked.
  const caseType: CaseType | null = loanForm.type
    ? (LOAN_TYPES[loanForm.type].caseType ?? (loanForm.caseType || null))
    : null;
  const personalizedRate = user?.personalizedPayoutRate ?? null;

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function close() {
    setForm({ customerName: "", amount: "", bank: "" });
    setLoanForm(EMPTY_LOAN_FORM);
    setSelectedPlan("");
    setError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const amount = Number(form.amount);
    if (!form.customerName || !amount) {
      setError("Enter the customer's name and a valid amount.");
      return;
    }
    const loan = loanFromForm(loanForm);
    if (!loan.ok) {
      setError(loan.error);
      return;
    }
    const problem = newCaseProblem({
      kind,
      caseType: caseTypeFor(loan.loan, loan.caseType),
      selectedPlan: selectedPlan || null,
      bank: form.bank,
    });
    if (problem) {
      setError(problem);
      return;
    }

    try {
      await createLead.mutateAsync({
        kind,
        customerName: form.customerName,
        loan: loan.loan,
        caseType: loan.caseType,
        amount,
        bank: form.bank || undefined,
        selectedPlan: !isConfirmation && selectedPlan ? selectedPlan : undefined,
      });
      toast.success(isConfirmation ? "Confirmation added" : "Lead created");
      close();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to create lead");
    }
  }

  const title = isConfirmation ? "Add confirmation" : "Add lead";

  // Confirmations are paid at the partner's Personalized rate, set by an admin.
  if (isConfirmation && personalizedRate == null) {
    return (
      <Modal open={open} onClose={close} title={title}>
        <p className="text-sm text-ink-600">
          Confirmations are Personalized cases that you manage yourself, paid at a rate an admin sets for you. No
          Personalized rate has been set for your account yet, so ask an admin to set one first.
        </p>
        <div className="mt-6 flex justify-end">
          <Button variant="secondary" onClick={close}>
            Close
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={close} title={title}>
      <form onSubmit={handleSubmit} className="h-full w-full space-y-4 overflow-y-auto md:max-h-[600px] md:max-w-[600px]">
        {isConfirmation && (
          <p className="rounded-lg bg-brand-50 px-3 py-2.5 text-sm text-brand-800">
            A confirmation is a secured case you manage fully yourself, including moving it through its stages.
          </p>
        )}
        <Input label="Customer name" value={form.customerName} onChange={(e) => update("customerName", e.target.value)} />
        <LoanProductFields value={loanForm} onChange={setLoanForm} securedOnly={isConfirmation} />
        <Input
          label="Loan amount (₹)"
          type="number"
          min="1"
          value={form.amount}
          onChange={(e) => update("amount", e.target.value)}
        />
        <LenderCombobox
          label={isConfirmation ? "Bank / NBFC / ARC" : "Bank / NBFC / ARC (optional)"}
          hint={
            isConfirmation
              ? "Required: the lender you're working this case with."
              : "Leave blank and the LB team will choose the lender."
          }
          value={form.bank}
          onChange={(v) => update("bank", v)}
        />

        {isConfirmation ? (
          <div className="rounded-lg border border-brand-500 bg-brand-50 px-3.5 py-2.5 text-sm">
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium text-ink-900">
                {PERSONALIZED_PLAN.label} ({splitLabel(personalizedRate!)})
              </span>
              <TermsLink href={PERSONALIZED_PLAN.termsUrl} />
            </span>
            <span className="block text-xs text-ink-500">{PERSONALIZED_PLAN.description}</span>
          </div>
        ) : caseType === "SECURED" ? (
          <PayoutPlanSelect value={selectedPlan} onChange={setSelectedPlan} />
        ) : caseType === "UNSECURED" ? (
          <p className="rounded-lg bg-ink-50 px-3 py-2.5 text-sm text-ink-600">
            Unsecured loans pay a flat <span className="font-medium text-ink-900">0.25% of the sanctioned amount</span>{" "}
            to you. No payout plan is needed.
          </p>
        ) : null}

        {error && <p className="text-sm text-status-red">{error}</p>}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" loading={createLead.isPending}>
            {isConfirmation ? "Add confirmation" : "Create lead"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
