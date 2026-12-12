import { notFound } from "next/navigation";
import Link from "next/link";
import { ALL_PAYOUT_PLANS, PAYOUT_PLANS, PERSONALIZED_PLAN } from "@/lib/business/payout-plans";
import type { PayoutPlan } from "@/types";

/*
 * Plan terms (requirements: "Updated Terms", linked doc):
 *   50-50        Full work handled by the LB team.
 *   70-30        Customer handled by the lead generator; bank handled by the LB team.
 *   Personalized Fully managed by the customer or the lead generator.
 * Plans apply to secured loans. Unsecured loans pay a flat 0.25% of the
 * sanctioned amount.
 */
const COMMON = [
  "Payout plans apply to secured loans. The partner's payout is their share of the commission the lender pays on the sanctioned amount, and is paid to the partner the lead is assigned to when it is disbursed.",
  "Unsecured loans don't use a plan: they pay a flat 0.25% of the sanctioned amount.",
  "Once a lead is submitted with a plan, the plan cannot be changed for that lead.",
];

const CONTENT: Record<PayoutPlan, { title: string; rateLabel: string; body: string[] }> = {
  "50-50": {
    title: "50-50 payout plan: Terms & Conditions",
    rateLabel: "Partner share: 50% · LB share: 50%",
    body: [
      "Under the 50-50 plan, the full work on the case is handled by the LB team: customer documentation, coordination with the lender and follow-up through to disbursal.",
      "The partner who brought the lead receives 50% of the lender's commission.",
      ...COMMON,
    ],
  },
  "70-30": {
    title: "70-30 payout plan: Terms & Conditions",
    rateLabel: "Partner share: 70% · LB share: 30%",
    body: [
      "Under the 70-30 plan, the customer is handled by the lead generator (the partner) and the bank is handled by the LB team.",
      "Because the partner takes on the customer side, they receive 70% of the lender's commission.",
      ...COMMON,
    ],
  },
  "90-10": {
    title: "90-10 payout plan (retired): Terms & Conditions",
    rateLabel: "Partner share: 10% · LB share: 90%",
    body: [
      "The 90-10 plan is no longer offered for new leads. Leads that were submitted on it keep it.",
      "Under this plan, the LB team handled nearly all the processing work, and the partner received 10% of the lender's commission.",
      ...COMMON.slice(0, 1),
    ],
  },
  PERSONALIZED: {
    title: "Personalized payout plan: Terms & Conditions",
    rateLabel: "Partner share set individually by an admin",
    body: [
      "Under the Personalized plan, the case is fully managed by the customer or the lead generator (the partner), including working it with the bank.",
      "The partner's share is a rate an admin has set specifically for their account. The option only appears if an admin has set one; if you don't see it, contact an admin.",
      "An admin may update the rate at any time; the rate applied to a lead is the one in effect for the partner it's assigned to when it is disbursed.",
      ...COMMON,
    ],
  },
};

export function generateStaticParams() {
  return ALL_PAYOUT_PLANS.map((plan) => ({ plan }));
}

export default function TermsPage({ params }: { params: { plan: string } }) {
  const plan = params.plan.toUpperCase() === "PERSONALIZED" ? "PERSONALIZED" : (params.plan as PayoutPlan);
  const content = CONTENT[plan];
  if (!content) notFound();

  return (
    <div className="min-h-screen bg-ink-50 px-4 py-12">
      <div className="mx-auto max-w-2xl rounded-xl border border-ink-100 bg-white p-8 shadow-card">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-700">
          {plan === "PERSONALIZED" ? PERSONALIZED_PLAN.label : PAYOUT_PLANS[plan].label} plan
        </p>
        <h1 className="mb-2 font-display text-xl font-semibold text-ink-900">{content.title}</h1>
        <p className="mb-6 text-sm font-medium text-ink-500">{content.rateLabel}</p>
        <div className="space-y-3 text-sm leading-relaxed text-ink-700">
          {content.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <Link
          href="/dashboard"
          className="mt-8 inline-block text-sm font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
