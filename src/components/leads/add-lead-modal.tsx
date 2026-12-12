"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/form";
import { LenderCombobox } from "@/components/ui/lender-combobox";
import { PayoutPlanSelect } from "@/components/leads/payout-plan-select";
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
import type { SelectablePlan } from "@/lib/business/payout-plans";
import type { CaseType } from "@/types";

export function AddLeadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const createLead = useCreateLead();

  const [form, setForm] = useState({
    customerName: "",
    amount: "",
    bank: "",
  });
  const [loanForm, setLoanForm] = useState<LoanFormValue>(EMPTY_LOAN_FORM);
  const [selectedPlan, setSelectedPlan] = useState<SelectablePlan | "">("");
  const [error, setError] = useState<string | null>(null);

  // Plans apply to secured loans only; known as soon as the loan type is picked.
  const caseType: CaseType | null = loanForm.type
    ? (LOAN_TYPES[loanForm.type].caseType ?? (loanForm.caseType || null))
    : null;

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);
    
    const amount = Number(form.amount);
    if (!form.customerName || !form.bank || !amount) {
      setError("Please fill in all fields with a valid amount.");
      return;
    }
    const loan = loanFromForm(loanForm);
    if (!loan.ok) {
      setError(loan.error);
      return;
    }
    const isSecured = caseTypeFor(loan.loan, loan.caseType) === "SECURED";
    if (isSecured && !selectedPlan) {
      setError("Please select a payout plan.");
      return;
    }

    try {
      await createLead.mutateAsync({
        customerName: form.customerName,
        loan: loan.loan,
        caseType: loan.caseType,
        amount,
        bank: form.bank,
        selectedPlan: isSecured && selectedPlan ? selectedPlan : undefined,
      });
      toast.success("Lead created");
      setForm({ customerName: "", amount: "", bank: "" });
      setLoanForm(EMPTY_LOAN_FORM);
      setSelectedPlan("");
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to create lead");
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add lead">
      <form onSubmit={handleSubmit} className="space-y-4 md:max-w-[600px] w-full md:max-h-[600px] h-full overflow-y-auto">
        <Input
          label="Customer name"
          value={form.customerName}
          onChange={(e) => update("customerName", e.target.value)}
        />
        <LoanProductFields value={loanForm} onChange={setLoanForm} />
        <Input
          label="Loan amount (₹)"
          type="number"
          min="1"
          value={form.amount}
          onChange={(e) => update("amount", e.target.value)}
        />
        <LenderCombobox value={form.bank} onChange={(v) => update("bank", v)} />
        {caseType === "SECURED" && (
          <PayoutPlanSelect
            value={selectedPlan}
            onChange={setSelectedPlan}
            personalizedPayoutRate={user?.personalizedPayoutRate}
          />
        )}
        {caseType === "UNSECURED" && (
          <p className="rounded-lg bg-ink-50 px-3 py-2.5 text-sm text-ink-600">
            Unsecured loans pay a flat <span className="font-medium text-ink-900">0.25% of the sanctioned amount</span>{" "}
            to you. No payout plan is needed.
          </p>
        )}

        {error && <p className="text-sm text-status-red">{error}</p>}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={createLead.isPending}>
            Create lead
          </Button>
        </div>
      </form>
    </Modal>
  );
}
