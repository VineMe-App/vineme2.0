"use client";

import { useMemo } from "react";
import {
  describeRange,
  inRange,
  type DateRange,
  type InsightsFilters,
} from "@/lib/dashboard/insights-filters";
import {
  countByPeriod,
  matchesAudience,
  plural,
  requestsIn,
} from "@/lib/dashboard/insights-measures";
import type { InsightsData, PersonOutcome } from "@/lib/dashboard/types";
import { outcomes, requestStatuses } from "@/lib/dashboard/terms";
import {
  archivedColor,
  ChartCard,
  ChartState,
  noRequestsColor,
  Scope,
  StackedPeriodChart,
  TabHeading,
  type Series,
} from "./charts";

type RequestSeries = "pending" | "active" | "inactive" | "archived";

/** Bottom of the stack first. */
const peopleSeries: Series<PersonOutcome>[] = [
  { key: "connected", label: outcomes.connected.label, color: "var(--chart-stage-4)" },
  { key: "not_yet_connected", label: outcomes.notYetConnected.label, color: "var(--chart-stage-1)" },
  { key: "archived", label: outcomes.archived.label, color: archivedColor },
  { key: "no_requests", label: outcomes.noRequests.label, color: noRequestsColor },
];

/**
 * An added or left request that never reached Attended. It should never
 * happen, so it only gets a series when there is one.
 */
const checkDataSeries: Series<PersonOutcome> = {
  key: "check_data",
  label: "Needs a data check",
  color: "var(--chart-stage-2)",
};

const requestSeries: Series<RequestSeries>[] = [
  { key: "active", label: requestStatuses.added.label, color: "var(--chart-stage-4)" },
  { key: "inactive", label: requestStatuses.left.label, color: "var(--chart-left)" },
  { key: "pending", label: requestStatuses.pending.label, color: "var(--chart-stage-1)" },
  { key: "archived", label: requestStatuses.archived.label, color: archivedColor },
];

const requestKeys = requestSeries.map((item) => item.key);

export function ActivityTab({
  data,
  filters,
  range,
  now,
}: {
  data: InsightsData;
  filters: InsightsFilters;
  range: DateRange;
  now: Date;
}) {
  const rangeStartMs = range.start ? range.start.getTime() : null;
  const rangeEndMs = range.end.getTime();
  const nowMs = now.getTime();

  const stableRange = useMemo<DateRange>(
    () => ({
      start: rangeStartMs === null ? null : new Date(rangeStartMs),
      end: new Date(rangeEndMs),
    }),
    [rangeStartMs, rangeEndMs],
  );

  const people = useMemo(
    () =>
      data.people.filter(
        (person) =>
          matchesAudience(person.isNewcomer, { who: filters.who }) &&
          inRange(person.signedUpAt, stableRange),
      ),
    [data.people, filters.who, stableRange],
  );
  const requests = useMemo(
    () => requestsIn(data.requests, { who: filters.who }, stableRange),
    [data.requests, filters.who, stableRange],
  );
  const who = filters.who === "newcomers" ? "Newcomers" : "Everyone";

  const shownPeopleSeries = useMemo(
    () =>
      people.some((person) => person.outcome === "check_data")
        ? [...peopleSeries, checkDataSeries]
        : peopleSeries,
    [people],
  );
  const peopleRows = useMemo(
    () =>
      countByPeriod(
        people,
        (person) => person.signedUpAt,
        (person) => person.outcome,
        shownPeopleSeries.map((item) => item.key),
        stableRange,
        filters.by,
        new Date(nowMs),
      ),
    [people, shownPeopleSeries, stableRange, filters.by, nowMs],
  );
  const requestRows = useMemo(
    () =>
      countByPeriod(
        requests,
        (request) => request.requestedAt,
        (request) =>
          requestKeys.includes(request.status as RequestSeries)
            ? (request.status as RequestSeries)
            : null,
        requestKeys,
        stableRange,
        filters.by,
        new Date(nowMs),
      ),
    [requests, stableRange, filters.by, nowMs],
  );

  return (
    <div className="mt-6">
      <TabHeading>How many people are signing up and asking to join?</TabHeading>
      <Scope>
        {who} {describeRange(range)}. People are counted by the day they signed
        up and requests by the day they were made, so one person can sign up in
        one {filters.by} and ask to join a group in another.
      </Scope>

      <div className="mt-6 grid gap-5">
        <ChartCard
          title={`People by the ${filters.by} they signed up`}
          description={`${plural(people.length, "person", "people")}, split by where they are now.`}
        >
          {people.length === 0 ? (
            <ChartState title="Nobody signed up in these dates.">
              Try a longer date range.
            </ChartState>
          ) : (
            <StackedPeriodChart
              rows={peopleRows}
              series={shownPeopleSeries}
              period={filters.by}
              unit="People"
            />
          )}
        </ChartCard>
        <ChartCard
          title={`Requests by the ${filters.by} they were made`}
          description={`${plural(requests.length, "request")}, split by what has happened to them since.`}
        >
          {requests.length === 0 ? (
            <ChartState title="No requests in these dates.">
              Try a longer date range.
            </ChartState>
          ) : (
            <StackedPeriodChart
              rows={requestRows}
              series={requestSeries}
              period={filters.by}
              unit="Requests"
            />
          )}
        </ChartCard>
      </div>
    </div>
  );
}
