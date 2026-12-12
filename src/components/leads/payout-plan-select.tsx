"use client";

import { clsx } from "clsx";
import {
  PAYOUT_PLANS,
  PERSONALIZED_PLAN,
  SELECTABLE_PLANS,
  splitLabel,
  type SelectablePlan,
} from "@/lib/business/payout-plans";

interface PlanOption {
  plan: SelectablePlan;
  label: string;
  description: string;
  termsUrl: string;
}

/** Payout plan for a new secured lead (unsecured leads pay a flat rate). */
export function PayoutPlanSelect({
  value,
  onChange,
  personalizedPayoutRate,
}: {
  value: SelectablePlan | "";
  onChange: (plan: SelectablePlan) => void;
  /** LB share (e.g. 0.2) set by an admin for the current user, or null if none. */
  personalizedPayoutRate: number | null | undefined;
}) {
  const options = SELECTABLE_PLANS.flatMap((plan): PlanOption[] => {
    if (plan === "PERSONALIZED") {
      if (personalizedPayoutRate == null) return [];
      return [
        {
          plan,
          // Partner share first, like the fixed plans: e.g. "Personalized (80-20)".
          label: `${PERSONALIZED_PLAN.label} (${splitLabel(personalizedPayoutRate)})`,
          description: PERSONALIZED_PLAN.description,
          termsUrl: PERSONALIZED_PLAN.termsUrl,
        },
      ];
    }
    const cfg = PAYOUT_PLANS[plan];
    return [{ plan, label: cfg.label, description: cfg.description, termsUrl: cfg.termsUrl }];
  });

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink-700">Payout plan</label>
      <div className="space-y-2">
        {options.map((opt) => (
          <label
            key={opt.plan}
            className={clsx(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 text-sm",
              value === opt.plan ? "border-brand-500 bg-brand-50" : "border-ink-100 bg-white"
            )}
          >
            <input
              type="radio"
              name="selectedPlan"
              className="mt-0.5"
              checked={value === opt.plan}
              onChange={() => onChange(opt.plan)}
            />
            <span className="flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink-900">{opt.label}</span>
                <a
                  href={opt.termsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-xs font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900"
                >
                  Terms
                </a>
              </span>
              <span className="block text-xs text-ink-400">{opt.description}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
