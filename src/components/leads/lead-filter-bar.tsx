"use client";

import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Select } from "@/components/ui/form";
import { LenderCombobox } from "@/components/ui/lender-combobox";
import { LOAN_TYPE_ORDER, LOAN_TYPES } from "@/lib/business/loan-products";
import { STATUS_FILTER_OPTIONS } from "@/lib/business/status-flow";
import { TIMEFRAMES } from "@/lib/business/timeframes";

/** Every lead-list filter; "" means not filtered. */
export interface LeadListFilters {
  search: string;
  caseType: string;
  verificationStatus: string;
  status: string;
  loanType: string;
  plan: string;
  kind: string;
  bank: string;
  assignedTo: string;
  created: string;
}

export const EMPTY_LEAD_FILTERS: LeadListFilters = {
  search: "",
  caseType: "",
  verificationStatus: "",
  status: "",
  loanType: "",
  plan: "",
  kind: "",
  bank: "",
  assignedTo: "",
  created: "",
};

/** Filters under "More filters". */
const MORE: (keyof LeadListFilters)[] = ["loanType", "plan", "kind", "bank", "assignedTo", "created"];

/**
 * Search plus every lead filter (requirements: "Add all filters"). The
 * common ones are always shown; the rest sit under "More filters", which
 * opens by itself when any of them is set. `partners` (Admin only) adds an
 * "Assigned to" filter.
 */
export function LeadFilterBar({
  filters,
  onChange,
  partners,
}: {
  filters: LeadListFilters;
  onChange: (filters: LeadListFilters) => void;
  partners?: { id: string; name: string }[];
}) {
  const moreActive = MORE.filter((k) => filters[k]).length;
  const [showMore, setShowMore] = useState(moreActive > 0);
  const anyActive = (Object.keys(filters) as (keyof LeadListFilters)[]).some((k) => filters[k]);
  const set = (patch: Partial<LeadListFilters>) => onChange({ ...filters, ...patch });

  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
          <input
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Search by customer name"
            className="focus-ring w-full rounded-lg border border-ink-100 bg-white py-2.5 pl-9 pr-3 text-sm placeholder:text-ink-300"
          />
        </div>

        <Select
          value={filters.caseType}
          onChange={(e) => set({ caseType: e.target.value })}
          placeholder="All case types"
          options={[
            { value: "SECURED", label: "Secured" },
            { value: "UNSECURED", label: "Unsecured" },
          ]}
          className="w-44"
        />

        <Select
          value={filters.verificationStatus}
          onChange={(e) => set({ verificationStatus: e.target.value })}
          placeholder="All verification"
          options={[
            { value: "RED", label: "Red — Not doable" },
            { value: "YELLOW", label: "Yellow — Docs pending" },
            { value: "GREEN", label: "Green — Ready" },
          ]}
          className="w-52"
        />

        <Select
          value={filters.status}
          onChange={(e) => set({ status: e.target.value })}
          placeholder="All statuses"
          options={STATUS_FILTER_OPTIONS}
          className="w-48"
        />

        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-ink-100 bg-white px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
          aria-expanded={showMore}
        >
          <SlidersHorizontal className="h-4 w-4" />
          More filters{moreActive ? ` (${moreActive})` : ""}
        </button>

        {anyActive && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_LEAD_FILTERS)}
            className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-ink-400 hover:text-ink-700"
          >
            <X className="h-4 w-4" />
            Clear
          </button>
        )}
      </div>

      {showMore && (
        <div className="flex flex-wrap items-start gap-3 rounded-lg border border-ink-100 bg-white p-3">
          <Select
            value={filters.loanType}
            onChange={(e) => set({ loanType: e.target.value })}
            placeholder="All loan types"
            options={LOAN_TYPE_ORDER.map((t) => ({ value: t, label: LOAN_TYPES[t].label }))}
            className="w-52"
          />
          <Select
            value={filters.plan}
            onChange={(e) => set({ plan: e.target.value })}
            placeholder="All payout plans"
            options={[
              { value: "50-50", label: "50-50" },
              { value: "70-30", label: "70-30" },
              { value: "PERSONALIZED", label: "Personalized" },
              { value: "90-10", label: "90-10 (retired)" },
            ]}
            className="w-48"
          />
          <Select
            value={filters.kind}
            onChange={(e) => set({ kind: e.target.value })}
            placeholder="Leads and confirmations"
            options={[
              { value: "LEAD", label: "Leads only" },
              { value: "CONFIRMATION", label: "Confirmations only" },
            ]}
            className="w-56"
          />
          <Select
            value={filters.created}
            onChange={(e) => set({ created: e.target.value })}
            placeholder="Created: any time"
            options={TIMEFRAMES.filter((t) => t.value !== "LIFETIME").map((t) => ({
              value: t.value,
              label: `Created ${t.label.toLowerCase()}`,
            }))}
            className="w-60"
          />
          {partners && (
            <Select
              value={filters.assignedTo}
              onChange={(e) => set({ assignedTo: e.target.value })}
              placeholder="Any partner"
              options={partners.map((p) => ({ value: p.id, label: p.name }))}
              className="w-52"
            />
          )}
          <div className="w-72">
            <LenderCombobox
              label=""
              hint=""
              placeholder="Any bank / NBFC / ARC"
              value={filters.bank}
              onChange={(v) => set({ bank: v })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
