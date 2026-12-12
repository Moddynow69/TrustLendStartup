"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { FiVisit, Lead, LeadAdminInfo, LeadKind, LeadLog, LeadRemark, LoanProduct, PaginatedResult } from "@/types";
import { DASHBOARD_STATS_KEY } from "@/hooks/use-dashboard";

export interface LeadFiltersInput {
  verificationStatus?: string;
  status?: string;
  caseType?: string;
  search?: string;
  loanType?: string;
  plan?: string;
  kind?: string;
  bank?: string;
  assignedTo?: string;
  created?: string;
  cursor?: string;
  limit?: number;
}

function buildQuery(filters: LeadFiltersInput): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** The server scopes results by role: partners get their own leads,
 * OPERATIONS/ADMIN get all leads. */
export function useLeads(filters: LeadFiltersInput = {}) {
  return useQuery({
    queryKey: ["leads", filters],
    // Keep the current rows on screen while a new search/filter/page loads.
    placeholderData: keepPreviousData,
    queryFn: () => api.get<PaginatedResult<Lead>>(`/api/leads${buildQuery(filters)}`),
  });
}

export function useLead(id: string | undefined) {
  return useQuery({
    queryKey: ["lead", id],
    queryFn: () =>
      api.get<{ lead: Lead; people: { createdByName: string | null; assignedToName: string | null } }>(
        `/api/leads/${id}`
      ),
    enabled: !!id,
  });
}

export function useLeadTimeline(id: string | undefined) {
  return useQuery({
    queryKey: ["lead-timeline", id],
    queryFn: () => api.get<{ logs: LeadLog[] }>(`/api/leads/${id}/timeline`),
    enabled: !!id,
  });
}

export function useCreateLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      kind: LeadKind;
      customerName: string;
      loan: LoanProduct;
      amount: number;
      /** Optional on a normal lead; required on a confirmation. */
      bank?: string;
      /** Only for "Other" loans; the server sets it for HL/LAP/PL/BL. */
      caseType?: "SECURED" | "UNSECURED";
      /** Normal secured leads only; confirmations are Personalized. */
      selectedPlan?: "50-50" | "70-30";
    }) => api.post<{ lead: Lead }>("/api/leads", input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
    },
  });
}

export function useSetVerificationStatus(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { verificationStatus: "RED" | "YELLOW" | "GREEN"; note?: string }) =>
      api.patch<{ lead: Lead }>(`/api/leads/${leadId}/verification-status`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead", leadId] });
      qc.invalidateQueries({ queryKey: ["lead-timeline", leadId] });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
    },
  });
}

export function useUpdateLeadStatus(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      status: string;
      rejectionReason?: string;
      note?: string;
      /** Lender commission as a percent; required for DISBURSED. */
      commissionRate?: number;
      /** Rupees; required for FINAL_SANCTION. */
      sanctionedAmount?: number;
      /** ISO timestamp of when the move actually happened. */
      occurredAt?: string;
    }) =>
      api.patch<{ lead: Lead }>(`/api/leads/${leadId}/status`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead", leadId] });
      qc.invalidateQueries({ queryKey: ["lead-timeline", leadId] });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["payouts"] });
      qc.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
    },
  });
}

/** Admin/Operations: choose or change the lead's bank / NBFC / ARC. */
export function useSetLeadBank(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bank: string) => api.patch<{ lead: Lead }>(`/api/leads/${leadId}/bank`, { bank }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead", leadId] });
      qc.invalidateQueries({ queryKey: ["lead-timeline", leadId] });
      qc.invalidateQueries({ queryKey: ["leads"] });
    },
  });
}

/** Admin-only lead information (the code used). */
export function useLeadAdminInfo(leadId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["lead-admin-info", leadId],
    queryFn: () => api.get<{ info: LeadAdminInfo }>(`/api/leads/${leadId}/admin-info`),
    enabled: !!leadId && enabled,
  });
}

export function useSetLeadAdminInfo(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { codeUsed: string | null }) =>
      api.put<{ info: LeadAdminInfo }>(`/api/leads/${leadId}/admin-info`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lead-admin-info", leadId] }),
  });
}

/** Records an unsecured lead's residential or office FI visit. */
export function useRecordFiVisit(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { visit: FiVisit; occurredAt?: string; note?: string }) =>
      api.post<{ lead: Lead }>(`/api/leads/${leadId}/fi-visits`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead", leadId] });
      qc.invalidateQueries({ queryKey: ["lead-timeline", leadId] });
    },
  });
}

/** Admin-only remarks on the lead's timeline sections. */
export function useLeadRemarks(leadId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["lead-remarks", leadId],
    queryFn: () => api.get<{ remarks: LeadRemark[] }>(`/api/leads/${leadId}/remarks`),
    enabled: !!leadId && enabled,
  });
}

export function useAddLeadRemark(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { section: string; text: string }) =>
      api.post<{ remark: LeadRemark }>(`/api/leads/${leadId}/remarks`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lead-remarks", leadId] }),
  });
}

/** Admin-only: hand a lead to another partner. */
export function useReassignLead(leadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { assignedTo: string; note?: string }) =>
      api.patch<{ lead: Lead }>(`/api/leads/${leadId}/assignee`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lead", leadId] });
      qc.invalidateQueries({ queryKey: ["lead-timeline", leadId] });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
    },
  });
}
