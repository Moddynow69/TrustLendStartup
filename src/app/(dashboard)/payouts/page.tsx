"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Wallet, CheckCircle2, Clock, PauseCircle } from "lucide-react";
import { Topbar } from "@/components/layout/topbar";
import { DataTable, type Column } from "@/components/ui/data-table";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { CardSkeleton } from "@/components/ui/skeleton";
import { PayoutStatusBadge } from "@/components/leads/status-badge";
import { Select } from "@/components/ui/form";
import { usePayoutSummary, usePayouts } from "@/hooks/use-payouts";
import { useAuth } from "@/hooks/use-auth";
import { partnerShareLabel } from "@/lib/business/payout-plans";
import { PAYOUT_STATUS_OPTIONS } from "@/lib/business/payout-status";
import type { Payout } from "@/types";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default function PayoutsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const { data, isLoading } = usePayouts({ status, limit: 50 });
  // Totals come from the server, so they cover every payout, not just this page.
  const { data: summaryData } = usePayoutSummary();
  const summary = summaryData?.summary;
  const isAdmin = user?.role === "ADMIN";

  const columns: Column<Payout>[] = [
    { header: "Lead ID", accessor: (p) => <span className="font-mono text-xs">{p.leadId.slice(0, 10)}…</span> },
    { header: "Sanctioned", accessor: (p) => (p.baseAmount != null ? rupees(p.baseAmount) : "—") },
    { header: "Commission", accessor: (p) => (p.commissionAmount != null ? rupees(p.commissionAmount) : "—") },
    { header: "Partner share", accessor: (p) => partnerShareLabel(p) },
    { header: "Payout", accessor: (p) => rupees(p.payoutAmount) },
    { header: "Status", accessor: (p) => <PayoutStatusBadge status={p.status} /> },
    { header: "Created", accessor: (p) => format(new Date(p.createdAt), "d MMM yyyy") },
  ];

  return (
    <div>
      <Topbar title="Payouts" />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {!summary ? (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <DashboardCard
              label={isAdmin ? "Total paid out" : "Total payout received"}
              value={rupees(summary.paidAmount)}
              icon={CheckCircle2}
              accent="green"
            />
            <DashboardCard
              label="Awaiting payment"
              value={`${summary.approved} · ${rupees(summary.awaitingAmount)}`}
              icon={Clock}
              accent="yellow"
            />
            <DashboardCard label="Dump/On hold" value={summary.hold} icon={PauseCircle} accent="red" />
            <DashboardCard label="Total payouts" value={summary.total} icon={Wallet} accent="brand" />
          </>
        )}
      </div>

      <div className="mb-4">
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          placeholder="All statuses"
          options={PAYOUT_STATUS_OPTIONS}
          className="w-48"
        />
      </div>

      <DataTable
        columns={columns}
        data={data?.items ?? []}
        loading={isLoading}
        keyExtractor={(p) => p.id}
        onRowClick={(p) => router.push(`/payouts/${p.id}`)}
        emptyMessage="No payouts yet. Payouts are created automatically when a lead is disbursed."
      />
    </div>
  );
}
