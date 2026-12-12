"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Topbar } from "@/components/layout/topbar";
import { DataTable, type Column } from "@/components/ui/data-table";
import { VerificationBadge } from "@/components/leads/verification-badge";
import { LeadStatusBadge } from "@/components/leads/status-badge";
import { EMPTY_LEAD_FILTERS, LeadFilterBar, type LeadListFilters } from "@/components/leads/lead-filter-bar";
import { LeadKindTag } from "@/components/leads/lead-kind-tag";
import { useLeads } from "@/hooks/use-leads";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useUsers } from "@/hooks/use-users";
import type { Lead } from "@/types";


export default function AdminPage() {
  const router = useRouter();
  const [filters, setFilters] = useState<LeadListFilters>(EMPTY_LEAD_FILTERS);

  const debouncedSearch = useDebouncedValue(filters.search.trim(), 300);
  const { data, isLoading } = useLeads({
    ...filters,
    search: debouncedSearch,
    limit: 50,
  });
  const { data: usersData } = useUsers();
  const nameById = new Map((usersData?.users ?? []).map((u) => [u.id, u.name]));
  const partners = (usersData?.users ?? [])
    .filter((u) => u.role === "PARTNER")
    .map((u) => ({ id: u.id, name: u.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const columns: Column<Lead>[] = [
    {
      header: "Customer",
      accessor: (l) => (
        <span className="font-medium text-ink-900">
          {l.customerName} <LeadKindTag kind={l.kind} />
        </span>
      ),
    },
    { header: "Case type", accessor: (l) => l.caseType },
    { header: "Verification", accessor: (l) => <VerificationBadge status={l.verificationStatus} /> },
    { header: "Status", accessor: (l) => <LeadStatusBadge status={l.status} /> },
    { header: "Assigned to", accessor: (l) => nameById.get(l.assignedTo) ?? "—" },
    { header: "Amount", accessor: (l) => `₹${l.amount.toLocaleString("en-IN")}` },
    { header: "Created", accessor: (l) => format(new Date(l.createdAt), "d MMM yyyy") },
  ];

  return (
    <div>
      <Topbar title="Admin panel" />

      <LeadFilterBar filters={filters} onChange={setFilters} partners={partners} />

      <DataTable
        columns={columns}
        data={data?.items ?? []}
        loading={isLoading}
        keyExtractor={(l) => l.id}
        onRowClick={(l) => router.push(`/leads/${l.id}`)}
        emptyMessage="No leads match your filters."
      />
    </div>
  );
}
