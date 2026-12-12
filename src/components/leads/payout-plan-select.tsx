"use client";

import { clsx } from "clsx";
import { PAYOUT_PLANS, SELECTABLE_PLANS, type SelectablePlan } from "@/lib/business/payout-plans";

/**
 * Payout plan for a new secured lead: 50-50 or 70-30. Unsecured leads pay a
 * flat rate, and Personalized cases are added as confirmations.
 */
export function PayoutPlanSelect({
  value,
  onChange,
}: {
  value: SelectablePlan | "";
  onChange: (plan: SelectablePlan) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink-700">Payout plan</label>
      <div className="space-y-2">
        {SELECTABLE_PLANS.map((plan) => {
          const cfg = PAYOUT_PLANS[plan];
          return (
            <label
              key={plan}
              className={clsx(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 text-sm",
                value === plan ? "border-brand-500 bg-brand-50" : "border-ink-100 bg-white"
              )}
            >
              <input
                type="radio"
                name="selectedPlan"
                className="mt-0.5"
                checked={value === plan}
                onChange={() => onChange(plan)}
              />
              <span className="flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink-900">{cfg.label}</span>
                  <TermsLink href={cfg.termsUrl} />
                </span>
                <span className="block text-xs text-ink-400">{cfg.description}</span>
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function TermsLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="text-xs font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900"
    >
      Terms
    </a>
  );
}
