"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { clsx } from "clsx";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import {
  OccurredAtField,
  localInputToIso,
  occurredAtInputProblem,
  toLocalInput,
} from "@/components/leads/occurred-at-field";
import { useUpdateLeadStatus } from "@/hooks/use-leads";
import { useAuth } from "@/hooks/use-auth";
import { initialPayoutStatus } from "@/lib/business/payout-status";
import {
  getNextValidStatuses,
  missingForTransition,
  STATUS_LABELS,
} from "@/lib/business/status-flow";
import {
  calculatePayout,
  computePayout,
  PAYOUT_PLANS,
  payoutTermsLabel,
} from "@/lib/business/payout-plans";
import { ApiClientError } from "@/lib/api-client";
import type { Lead, LeadStatus } from "@/types";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function StatusUpdateModal({
  lead,
  open,
  onClose,
}: {
  lead: Lead;
  open: boolean;
  onClose: () => void;
}) {
  const nextOptions = getNextValidStatuses(lead.caseType, lead.status);
  const [selected, setSelected] = useState<LeadStatus | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [commissionInput, setCommissionInput] = useState("");
  const [sanctionedInput, setSanctionedInput] = useState("");
  const [when, setWhen] = useState("");
  // Only send a date the user actually chose: the default ("now", to the
  // minute) can fall a few seconds before the current stage began.
  const [whenTouched, setWhenTouched] = useState(false);
  const mutation = useUpdateLeadStatus(lead.id);
  const { user } = useAuth();

  useEffect(() => {
    if (open) setWhen(toLocalInput(new Date()));
  }, [open]);

  // Clear the form whenever the window closes (Cancel, X, Escape, backdrop
  // or after saving), so reopening it never shows abandoned input.
  function close() {
    setSelected(null);
    setRejectionReason("");
    setCommissionInput("");
    setSanctionedInput("");
    setWhenTouched(false);
    onClose();
  }

  const isRejectSelected = selected === "REJECTED";
  const isDisburseSelected = selected === "DISBURSED";
  // Unsecured leads pay a flat 0.25% of the sanctioned amount: no commission to enter.
  const isSecured = lead.caseType === "SECURED";
  const needsCommission = isDisburseSelected && isSecured;
  const needsSanctioned =
    selected === "FINAL_SANCTION" ||
    (isDisburseSelected && lead.sanctionedAmount == null);

  const sanctioned = Number(sanctionedInput);
  const sanctionedValid =
    sanctionedInput.trim() !== "" &&
    Number.isFinite(sanctioned) &&
    sanctioned > 0;
  const commissionPct = Number(commissionInput);
  const commissionValid =
    commissionInput.trim() !== "" &&
    Number.isFinite(commissionPct) &&
    commissionPct > 0 &&
    commissionPct <= 100;

  // Payouts are calculated on the sanctioned amount.
  const payoutBase =
    lead.sanctionedAmount ?? (sanctionedValid ? sanctioned : null);
  // The PERSONALIZED split depends on the payee's profile, which only the
  // server resolves, so the preview shows the partner share for fixed plans only.
  const plan = lead.selectedPlan;
  const preview =
    isSecured &&
    commissionValid &&
    payoutBase != null &&
    plan &&
    plan !== "PERSONALIZED"
      ? calculatePayout(
          payoutBase,
          commissionPct / 100,
          PAYOUT_PLANS[plan].rate,
        )
      : null;
  const commissionAmount =
    isSecured && commissionValid && payoutBase != null
      ? calculatePayout(payoutBase, commissionPct / 100, 0).commissionAmount
      : null;
  const flatPayout =
    !isSecured && payoutBase != null
      ? computePayout(payoutBase, { scheme: "UNSECURED_FLAT" }).payoutAmount
      : null;

  // FI visits (and anything else the server would refuse) block moving on.
  const blocked = selected
    ? missingForTransition(lead, selected, {
        sanctionedAmount: needsSanctioned
          ? sanctionedValid
            ? sanctioned
            : undefined
          : undefined,
        commissionRate: needsCommission
          ? commissionValid
            ? commissionPct
            : undefined
          : undefined,
      })
    : null;
  const fiBlocked =
    selected && selected !== "REJECTED" && blocked?.startsWith("Record the")
      ? blocked
      : null;
  const whenProblem = whenTouched
    ? occurredAtInputProblem(when, lead.stageEnteredAt ?? lead.createdAt)
    : null;

  const canSubmit =
    !!selected &&
    !fiBlocked &&
    !whenProblem &&
    (!isRejectSelected || !!rejectionReason.trim()) &&
    (!needsSanctioned || sanctionedValid) &&
    (!needsCommission || commissionValid);

  async function handleSubmit() {
    if (!selected || !canSubmit) return;
    try {
      await mutation.mutateAsync({
        status: selected,
        rejectionReason: isRejectSelected ? rejectionReason : undefined,
        commissionRate: needsCommission ? commissionPct : undefined,
        sanctionedAmount: needsSanctioned ? sanctioned : undefined,
        occurredAt: whenTouched
          ? (localInputToIso(when) ?? undefined)
          : undefined,
      });
      toast.success(`Lead moved to ${STATUS_LABELS[selected] ?? selected}`);
      close();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update status",
      );
    }
  }

  if (nextOptions.length === 0) {
    return (
      <Modal open={open} onClose={close} title="Update status">
        <p className="text-sm text-ink-500">
          This lead is at a terminal stage (
          {STATUS_LABELS[lead.status] ?? lead.status}) and cannot move further.
        </p>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={close} title="Update status">
      <div className="space-y-3">
        <p className="text-xs uppercase tracking-wide text-ink-400">
          Current: {STATUS_LABELS[lead.status] ?? lead.status}
        </p>
        {nextOptions.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => setSelected(opt)}
            className={clsx(
              "focus-ring block w-full rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors",
              selected === opt
                ? opt === "REJECTED"
                  ? "border-status-red bg-red-50 text-status-red"
                  : "border-brand-500 bg-brand-50 text-brand-700"
                : "border-ink-100 text-ink-700 hover:bg-ink-50",
            )}
          >
            {STATUS_LABELS[opt] ?? opt}
          </button>
        ))}

        {fiBlocked && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {fiBlocked}
          </p>
        )}

        {isRejectSelected && (
          <textarea
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Reason for rejection (required)"
            rows={3}
            className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2 text-sm placeholder:text-ink-300"
          />
        )}

        {needsSanctioned && (
          <Input
            label="Sanctioned amount (₹)"
            type="number"
            min="1"
            step="1"
            placeholder={`Loan amount: ${lead.amount.toLocaleString("en-IN")}`}
            value={sanctionedInput}
            onChange={(e) => setSanctionedInput(e.target.value)}
            hint={
              isDisburseSelected
                ? "This lead reached Final Sanction before the sanctioned amount was recorded. Payouts are calculated on it."
                : "The amount the lender sanctioned. Payouts are calculated on it."
            }
            error={
              sanctionedInput.trim() !== "" && !sanctionedValid
                ? "Enter an amount greater than zero."
                : undefined
            }
          />
        )}

        {isDisburseSelected && (
          <div className="space-y-2">
            {user && initialPayoutStatus(user.role) === "HOLD" && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                The payout will start in Dump/On hold until an Admin checks the commission and releases it.
              </p>
            )}
            {lead.sanctionedAmount != null && (
              <p className="text-sm text-ink-500">
                Sanctioned amount:{" "}
                <span className="font-medium text-ink-900">
                  {rupees(lead.sanctionedAmount)}
                </span>
              </p>
            )}
            {!isSecured && (
              <dl className="rounded-lg bg-ink-50 px-3 py-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-500">
                    Partner payout (flat 0.25% of sanctioned amount)
                  </dt>
                  <dd className="font-medium text-ink-900">
                    {flatPayout != null ? rupees(flatPayout) : "—"}
                  </dd>
                </div>
              </dl>
            )}
            {isSecured && (
              <Input
                label="Lender commission (% of sanctioned amount)"
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="e.g. 1.5"
                value={commissionInput}
                onChange={(e) => setCommissionInput(e.target.value)}
                error={
                  commissionInput.trim() !== "" && !commissionValid
                    ? "Enter a percentage greater than 0 and at most 100."
                    : undefined
                }
              />
            )}
            {commissionAmount != null && (
              <dl className="space-y-1 rounded-lg bg-ink-50 px-3 py-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-500">Commission</dt>
                  <dd className="font-medium text-ink-900">
                    {rupees(commissionAmount)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-500">
                    Partner payout
                    {preview
                      ? ` (${Math.round(preview.payoutRate * 100)}%, ${payoutTermsLabel(lead)} plan)`
                      : ""}
                  </dt>
                  <dd className="font-medium text-ink-900">
                    {preview
                      ? rupees(preview.payoutAmount)
                      : "Split by the partner's personalized rate"}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        )}

        {selected && !fiBlocked && (
          <OccurredAtField
            value={when}
            onChange={(v) => {
              setWhen(v);
              setWhenTouched(true);
            }}
            earliest={lead.stageEnteredAt ?? lead.createdAt}
          />
        )}
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={close}>
          Cancel
        </Button>
        <Button
          variant={isRejectSelected ? "danger" : "primary"}
          onClick={handleSubmit}
          loading={mutation.isPending}
          disabled={!canSubmit}
        >
          Confirm
        </Button>
      </div>
    </Modal>
  );
}
