"use client";

import { useRememberFilters } from "@/lib/dashboard/session";
import { DashboardLoader, usePageLoader } from "@/components/dashboard/DashboardLoader";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DashboardPage } from "@/components/dashboard/DashboardPage";
import { InsightsBoard } from "@/components/dashboard/InsightsBoard";
import { useAdmin } from "@/lib/dashboard/admin-context";
import {
  filterParams,
  parseFilters,
  type InsightsFilters,
} from "@/lib/dashboard/insights-filters";
import { fetchInsights } from "@/lib/dashboard/queries";
import { useDashboardQuery } from "@/lib/dashboard/use-dashboard-query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function InsightsPage() {
  // useSearchParams needs a Suspense boundary on prerendered pages.
  return (
    <Suspense fallback={<DashboardLoader label="Loading insights" />}>
      <InsightsView />
    </Suspense>
  );
}

function InsightsView() {
  const { churchName } = useAdmin();
  const query = useDashboardQuery(fetchInsights);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useRememberFilters(pathname, searchParams.toString());
  const filters = parseFilters(searchParams);

  const setFilters = (changes: Partial<InsightsFilters>) => {
    const next = filterParams({ ...filters, ...changes }).toString();
    router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
  };

  const loader = usePageLoader(query.status === "loading", "Loading insights");
  if (loader) return loader;

  return (
    <DashboardPage>
      <h1 className="font-heading text-3xl font-bold sm:text-4xl">
        How are people getting connected at {churchName ?? "your church"}?
      </h1>

      {query.status === "error" ? (
        <Alert variant="error" className="mt-8">
          <AlertTitle>We could not load your insights</AlertTitle>
          <AlertDescription>Refresh to try again.</AlertDescription>
        </Alert>
      ) : null}
      {query.status === "ready" ? (
        <InsightsBoard
          data={query.data}
          filters={filters}
          onChange={setFilters}
        />
      ) : null}
    </DashboardPage>
  );
}
