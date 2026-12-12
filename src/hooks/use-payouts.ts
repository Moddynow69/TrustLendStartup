"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { Payout, PayoutLog, PayoutStatus, PayoutSummary, PaginatedResult } from "@/types";
import { DASHBOARD_STATS_KEY } from "@/hooks/use-dashboard";

export function usePayouts(filters: { status?: string; cursor?: string; limit?: number } = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => v && params.set(k, String(v)));
  const qs = params.toString();

  return useQuery({
    queryKey: ["payouts", filters],
    // Keep the current rows on screen while a new search/filter/page loads.
    placeholderData: keepPreviousData,
    queryFn: () => api.get<PaginatedResult<Payout>>(`/api/payouts${qs ? `?${qs}` : ""}`),
  });
}

/** Role-scoped totals. Keyed under "payouts" so every payout change refreshes it. */
export function usePayoutSummary() {
  return useQuery({
    queryKey: ["payouts", "summary"],
    queryFn: () => api.get<{ summary: PayoutSummary }>("/api/payouts/summary"),
  });
}

export function usePayout(id: string | undefined) {
  return useQuery({
    queryKey: ["payout", id],
    queryFn: () => api.get<{ payout: Payout }>(`/api/payouts/${id}`),
    enabled: !!id,
  });
}

export function usePayoutTimeline(id: string | undefined) {
  return useQuery({
    queryKey: ["payout-timeline", id],
    queryFn: () => api.get<{ logs: PayoutLog[] }>(`/api/payouts/${id}/timeline`),
    enabled: !!id,
  });
}

export function useUpdatePayoutStatus(payoutId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (status: PayoutStatus) =>
      api.patch<{ payout: Payout }>(`/api/payouts/${payoutId}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payout", payoutId] });
      // The timeline gains an entry with every move.
      qc.invalidateQueries({ queryKey: ["payout-timeline", payoutId] });
      qc.invalidateQueries({ queryKey: ["payouts"] });
      qc.invalidateQueries({ queryKey: DASHBOARD_STATS_KEY });
    },
  });
}
