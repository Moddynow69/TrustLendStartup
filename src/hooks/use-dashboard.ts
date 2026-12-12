"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { DashboardStats } from "@/types";
import type { Timeframe } from "@/lib/business/timeframes";

/** Query key for the dashboard counts; lead and payout mutations invalidate it. */
export const DASHBOARD_STATS_KEY = ["dashboard-stats"] as const;

export function useDashboardStats(timeframe: Timeframe) {
  return useQuery({
    // Starts with DASHBOARD_STATS_KEY, so invalidating that refreshes every timeframe.
    queryKey: [...DASHBOARD_STATS_KEY, timeframe],
    queryFn: () => api.get<{ stats: DashboardStats }>(`/api/dashboard?timeframe=${timeframe}`),
    placeholderData: keepPreviousData,
  });
}
