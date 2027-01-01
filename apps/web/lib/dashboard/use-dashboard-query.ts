"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useAdmin, type AdminContextValue } from "./admin-context";
import {
  fetchOverview,
  fetchPendingRequestsForChart,
  fetchGroups,
  fetchMembers,
  fetchInsights,
  fetchFollowUps,
} from "./queries";

type Fetcher<T> = (admin: AdminContextValue) => Promise<T>;

export async function fetchProfile({ supabase, userId }: AdminContextValue) {
  const { data, error } = await supabase
    .from("users")
    .select("bio, created_at")
    .eq("id", userId)
    .single();
  if (error || !data) throw error ?? new Error("Missing profile");
  return data as { bio: string | null; created_at: string };
}

const reads = [
  ["overview", fetchOverview, 30],
  ["chart", fetchPendingRequestsForChart, 30],
  ["follow-ups", fetchFollowUps, 30],
  ["groups", fetchGroups, 120],
  ["members", fetchMembers, 120],
  ["insights", fetchInsights, 300],
  ["profile", fetchProfile, 300],
] as const;

export function dashboardOptions<T>(
  admin: AdminContextValue,
  fetcher: Fetcher<T>,
) {
  const read = reads.find(([, load]) => load === fetcher);
  if (!read) throw new Error("Unknown dashboard query");
  return {
    queryKey: [
      "dashboard",
      admin.userId,
      admin.churchId,
      admin.serviceId,
      read[0],
    ],
    queryFn: () => fetcher(admin),
    staleTime: read[2] * 1000,
  };
}

type QueryState<T> =
  | { status: "loading"; data: null }
  | { status: "error"; data: null }
  | { status: "ready"; data: T };

export function useDashboardQuery<T>(fetcher: Fetcher<T>): QueryState<T> {
  const query = useQuery(dashboardOptions(useAdmin(), fetcher));
  // Never fall back to stale results after an explicit access denial.
  const code = (query.error as { code?: string } | null)?.code;
  if (code === "42501" || code?.startsWith("PGRST30"))
    return { status: "error", data: null };
  if (query.data !== undefined) return { status: "ready", data: query.data };
  return query.isError
    ? { status: "error", data: null }
    : { status: "loading", data: null };
}

/**
 * Loads every page's numbers again after a change is saved. Resolves once the
 * page on screen is up to date; the others reload when they're next opened.
 */
export function useRefreshDashboard() {
  const client = useQueryClient();
  return useCallback(
    () => client.invalidateQueries({ queryKey: ["dashboard"] }),
    [client],
  );
}

// Short pointer crossings shouldn't trigger expensive dashboard reads.
export function usePrefetchDashboard() {
  const admin = useAdmin();
  const client = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return (href: string) => {
    const start = () => {
      cancel();
      if (
        (navigator as Navigator & { connection?: { saveData?: boolean } })
          .connection?.saveData
      )
        return;
      timer.current = setTimeout(() => {
        for (const [key, fetcher] of reads) {
          const page =
            key === "overview" || key === "chart"
              ? "/dashboard"
              : "/dashboard/" + key;
          if (href === page)
            void client.prefetchQuery(
              dashboardOptions<unknown>(admin, fetcher),
            );
        }
      }, 120);
    };
    return {
      onMouseEnter: start,
      onFocus: start,
      onMouseLeave: cancel,
      onBlur: cancel,
      onClick: cancel,
    };
  };
}
