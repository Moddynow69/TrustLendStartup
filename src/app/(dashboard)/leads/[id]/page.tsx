"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import { Topbar } from "@/components/layout/topbar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { VerificationBadge } from "@/components/leads/verification-badge";
import { LeadStatusBadge } from "@/components/leads/status-badge";
import { LeadTimeline } from "@/components/leads/lead-timeline";
import { VerificationModal } from "@/components/leads/verification-modal";
import { StatusUpdateModal } from "@/components/leads/status-update-modal";
import { FiVisitModal } from "@/components/leads/fi-visit-modal";
import { SectionRemarks } from "@/components/leads/section-remarks";
import { SetBankModal } from "@/components/leads/set-bank-modal";
import { AdminCodeUsed } from "@/components/leads/admin-code-used";
import { LeadKindTag } from "@/components/leads/lead-kind-tag";
import { ReassignLeadModal } from "@/components/leads/reassign-lead-modal";
import { DocumentsCard } from "@/components/documents/documents-card";
import { useLead, useLeadRemarks, useLeadTimeline } from "@/hooks/use-leads";
import { useAuth } from "@/hooks/use-auth";
import { canReassignLead, canSetVerificationStatus, canUpdateCaseStatus, canViewAllLeads } from "@/lib/business/permissions";
import { currentStage, isTerminalStatus } from "@/lib/business/status-flow";
import { payoutTermsLabel } from "@/lib/business/payout-plans";
import { fullLoanLabel } from "@/lib/business/loan-products";
import { allowedVerificationColors } from "@/lib/business/verification";
import type { FiVisit } from "@/types";

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { data, isLoading } = useLead(id);
  const { data: timelineData } = useLeadTimeline(id);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [fiVisit, setFiVisit] = useState<FiVisit | null>(null);
  const [bankOpen, setBankOpen] = useState(false);
  // Remarks are Admin-only: other roles never request them.
  const isAdmin = user?.role === "ADMIN";
  const { data: remarksData } = useLeadRemarks(id, isAdmin);

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const lead = data.lead;
  const people = data.people;
  // Closed leads can't be reassigned: their payout (if any) is already settled.
  const canReassign = user && canReassignLead(user.role) && !isTerminalStatus(lead.status);
  // Closed (DISBURSED/REJECTED) leads have no verification changes left.
  const canVerify =
    user && canSetVerificationStatus(user.role) && allowedVerificationColors(lead.status).length > 0;
  const canProgress = user && canUpdateCaseStatus(user, lead) && lead.verificationStatus === "GREEN";
  // Admin and Operations (the LB team) choose the lender while the lead is open.
  const canSetBank = !!user && canViewAllLeads(user.role) && !isTerminalStatus(lead.status);

  return (
    <div>
      <Topbar
        title={
          <>
            {lead.customerName}
            <LeadKindTag kind={lead.kind} />
          </>
        }
        actions={
          <>
            {canSetBank && (
              <Button variant="secondary" onClick={() => setBankOpen(true)}>
                {lead.bank ? "Change bank" : "Set bank"}
              </Button>
            )}
            {canVerify && (
              <Button variant="secondary" onClick={() => setVerifyOpen(true)}>
                Set verification
              </Button>
            )}
            {canReassign && (
              <Button variant="secondary" onClick={() => setReassignOpen(true)}>
                Reassign
              </Button>
            )}
            {canProgress && <Button onClick={() => setStatusOpen(true)}>Update status</Button>}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <div className="rounded-xl border border-ink-100 bg-white p-5 shadow-card">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-400">
              Lead details
            </h3>
            <dl className="space-y-3 text-sm">
              <Row label="Product" value={lead.loan ? fullLoanLabel(lead.loan) : lead.productType} />
              <Row
                label="Bank"
                value={lead.bank ?? <span className="font-normal text-ink-400">Not chosen yet (LB team)</span>}
              />
              <Row label="Amount" value={`₹${lead.amount.toLocaleString("en-IN")}`} />
              <Row
                label="Sanctioned amount"
                value={lead.sanctionedAmount != null ? `₹${lead.sanctionedAmount.toLocaleString("en-IN")}` : "—"}
              />
              <Row label="Case type" value={lead.caseType} />
              <Row label="Verification" value={<VerificationBadge status={lead.verificationStatus} />} />
              <Row label="Status" value={<LeadStatusBadge status={lead.status} />} />
              <Row label="Payout" value={payoutTermsLabel(lead)} />
              <Row label="Created by" value={people.createdByName ?? "—"} />
              <Row
                label="Assigned to"
                value={lead.assignedTo === user?.id ? "You" : (people.assignedToName ?? "—")}
              />
              <Row label="Created" value={format(new Date(lead.createdAt), "d MMM yyyy, h:mm a")} />
            </dl>
            {isAdmin && <AdminCodeUsed leadId={lead.id} />}

            {lead.status === "REJECTED" && lead.rejectionReason && (
              <div className="mt-4 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-status-red">
                <p className="font-medium">Rejection reason</p>
                <p>{lead.rejectionReason}</p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-ink-100 bg-white p-6 shadow-card">
            <h3 className="mb-5 text-sm font-semibold uppercase tracking-wide text-ink-400">Timeline</h3>
            <LeadTimeline
              lead={lead}
              logs={timelineData?.logs ?? []}
              onRecordVisit={canProgress && currentStage(lead.status) === "FI" ? setFiVisit : undefined}
              renderSectionExtra={
                isAdmin
                  ? (section) => (
                      <SectionRemarks
                        leadId={lead.id}
                        section={section}
                        remarks={(remarksData?.remarks ?? []).filter((r) => r.section === section)}
                      />
                    )
                  : undefined
              }
            />
          </div>
          {user && <DocumentsCard lead={lead} user={user} />}
        </div>
      </div>

      {canVerify && (
        <VerificationModal
          leadId={lead.id}
          leadStatus={lead.status}
          hasBank={!!lead.bank}
          open={verifyOpen}
          onClose={() => setVerifyOpen(false)}
        />
      )}
      {canReassign && (
        <ReassignLeadModal
          lead={lead}
          assignedToName={people.assignedToName}
          open={reassignOpen}
          onClose={() => setReassignOpen(false)}
        />
      )}
      {canProgress && (
        <StatusUpdateModal lead={lead} open={statusOpen} onClose={() => setStatusOpen(false)} />
      )}
      {canSetBank && <SetBankModal lead={lead} open={bankOpen} onClose={() => setBankOpen(false)} />}
      {canProgress && <FiVisitModal lead={lead} visit={fiVisit} onClose={() => setFiVisit(null)} />}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-ink-400">{label}</dt>
      <dd className="font-medium text-ink-800">{value}</dd>
    </div>
  );
}
