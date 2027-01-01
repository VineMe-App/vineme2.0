"use client";

import { InfoIcon } from "lucide-react";
import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@/components/ui/card";
import {
  Popover,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  describeRange,
  type DateRange,
  type InsightsFilters,
} from "@/lib/dashboard/insights-filters";
import {
  buildTeamBucketRows,
  fromStageDates,
  inTimeMeasureKeys,
  plural,
  requestsIn,
  STAGE_DATES_FROM,
  summariseAllInTime,
  yearBefore,
  type InTimeSummary,
  type TeamBucketRow,
} from "@/lib/dashboard/insights-measures";
import type { InTimeMeasure, InsightsData } from "@/lib/dashboard/types";
import { inTimeCounting, inTimeMeasures } from "@/lib/dashboard/terms";
import {
  axisTick,
  chartFont,
  ChartCard,
  ChartTip,
  EmptyChart,
  Legend,
  Scope,
  TabHeading,
} from "./charts";

const lineColors: Record<InTimeMeasure, string> = {
  reachedOut: "var(--chart-stage-2)",
  spokenTo: "var(--chart-stage-3)",
  attended: "var(--chart-stage-4)",
};

/** "58% · 12 of 21", or "Not known yet" with nothing to judge. */
export function rateWithCount(summary: InTimeSummary) {
  return summary.rate === null
    ? "Not known yet"
    : `${summary.rate}% · ${summary.hits} of ${summary.judged}`;
}

/** One line of a popover key: a sample on the left, then what it means. */
export function KeyItem({
  sample,
  children,
}: {
  sample: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className="flex w-16 shrink-0 justify-end">
        {sample}
      </span>
      <span>{children}</span>
    </li>
  );
}

/** A short piece of a chart line with a point on it, as drawn on this tab. */
function LineSample({ color, hollow = false }: { color: string; hollow?: boolean }) {
  return (
    <svg width="40" height="12" viewBox="0 0 40 12" className="mt-1 shrink-0">
      <line x1="2" y1="6" x2="38" y2="6" stroke={color} strokeWidth="2" />
      <circle
        cx="20"
        cy="6"
        r={hollow ? 4 : 3}
        fill={hollow ? "var(--card)" : color}
        stroke={color}
        strokeWidth="2"
      />
    </svg>
  );
}

/**
 * The "How are these counted?" popover. `children` adds a section at the top
 * about the tab it's on, such as how to read the Groups table.
 */
export function HowCounted({ children }: { children?: React.ReactNode } = {}) {
  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="outline" size="sm" />}
      >
        <InfoIcon aria-hidden />
        How are these counted?
      </PopoverTrigger>
      <PopoverPopup align="end" className="w-[min(28rem,calc(100vw-2rem))] text-pretty">
        <PopoverTitle className="text-base">How are these counted?</PopoverTitle>
        {children ? (
          <div className="mt-2 mb-4 border-b pb-4 text-sm">{children}</div>
        ) : null}
        <p className="mt-1 text-muted-foreground text-sm">
          Each measure counts from the day someone asked to join. A request
          only counts once we know how it turned out.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="pb-1 pr-3 font-medium">What happened</th>
              <th className="pb-1 pr-3 font-medium">Counts?</th>
              <th className="pb-1 font-medium">Result</th>
            </tr>
          </thead>
          <tbody>
            {inTimeCounting.map((row) => (
              <tr key={row.happened} className="border-t align-top">
                <td className="py-1.5 pr-3">{row.happened}</td>
                <td className="py-1.5 pr-3">{row.counts}</td>
                <td className="py-1.5">{row.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-muted-foreground text-sm">
          Skipping a stage counts as reaching it: going straight to Attended
          counts as reached out and spoken to on that day.
        </p>
      </PopoverPopup>
    </Popover>
  );
}

function MeasureCard({
  measure,
  summary,
  lastYear,
}: {
  measure: InTimeMeasure;
  summary: InTimeSummary;
  lastYear: InTimeSummary | null;
}) {
  const term = inTimeMeasures[measure];
  return (
    <Card>
      <CardHeader>
        <CardDescription>{term.label}</CardDescription>
        <CardTitle className="flex items-baseline gap-2">
          <span className="font-heading text-5xl font-bold">
            {summary.rate === null ? "–" : `${summary.rate}%`}
          </span>
          {lastYear?.rate != null && summary.rate !== null ? (
            <span className="text-muted-foreground text-base font-normal">
              ({lastYear.rate}% last year)
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardPanel className="flex flex-col gap-1 pt-0 text-muted-foreground text-sm">
        <span>
          {summary.judged
            ? `${summary.hits} of ${plural(summary.judged, "request")} in time.`
            : "No requests to count yet."}
        </span>
        {summary.averageDays !== null ? (
          <span>
            {summary.averageDays} days on average from the request, across
            the {plural(summary.reached, "request")} that got there.
          </span>
        ) : null}
      </CardPanel>
    </Card>
  );
}

export function TeamTab({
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

  const counted = useMemo(
    () =>
      fromStageDates({
        start: rangeStartMs === null ? null : new Date(rangeStartMs),
        end: new Date(rangeEndMs),
      }),
    [rangeStartMs, rangeEndMs],
  );
  const requests = useMemo(
    () => requestsIn(data.requests, { who: filters.who }, counted),
    [data.requests, filters.who, counted],
  );
  // Last year only compares like for like once stage dates cover all of it.
  const previousSummaries = useMemo(() => {
    const previous = yearBefore(counted);
    if (!previous.start || previous.start < STAGE_DATES_FROM) return null;
    return summariseAllInTime(
      requestsIn(data.requests, { who: filters.who }, previous),
    );
  }, [data.requests, filters.who, counted]);
  const who = filters.who === "newcomers" ? "Newcomers'" : "All";

  const summaries = useMemo(() => summariseAllInTime(requests), [requests]);

  const rows = useMemo(
    () => buildTeamBucketRows(requests, counted, filters.by, new Date(nowMs)),
    [requests, counted, filters.by, nowMs],
  );
  type Row = TeamBucketRow;
  const inProgressRow = useMemo(
    () => rows.find((row) => row.inProgress),
    [rows],
  );
  const reversedRows = useMemo(() => [...rows].reverse(), [rows]);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <TabHeading>How quickly are we following up?</TabHeading>
        <HowCounted>
          <h3 className="font-medium">Reading this tab</h3>
          <ul className="mt-2 space-y-2 text-muted-foreground">
            {inTimeMeasureKeys.map((key) => (
              <KeyItem key={key} sample={<LineSample color={lineColors[key]} />}>
                <span className="font-medium text-foreground">
                  {inTimeMeasures[key].label}
                </span>
                : {inTimeMeasures[key].description}
              </KeyItem>
            ))}
            <KeyItem sample={<LineSample color="var(--muted-foreground)" hollow />}>
              <span className="font-medium text-foreground">In progress</span>:
              a hollow point is this {filters.by}, which isn&apos;t over yet. More
              of its requests count as their limits pass.
            </KeyItem>
          </ul>
          <ul className="mt-3 list-disc space-y-1 pl-4 text-muted-foreground">
            <li>
              The figure in brackets on each card, such as &ldquo;(73% last
              year)&rdquo;, is the same dates a year earlier. It shows once stage
              dates cover the whole of that year.
            </li>
            <li>
              Stage dates were first recorded in January&nbsp;2026, so this tab
              starts there.
            </li>
          </ul>
        </HowCounted>
      </div>
      <Scope>
        {who} requests made {describeRange(counted)}, each counted from the day
        they asked.
      </Scope>

      {!data.measuresAvailable ? (
        <Card className="mt-6">
          <CardPanel className="flex min-h-48">
            <EmptyChart>
              These figures will appear once the latest database update is live.
            </EmptyChart>
          </CardPanel>
        </Card>
      ) : (
        <>
          <div className="mt-6 grid gap-5 lg:grid-cols-3">
            {inTimeMeasureKeys.map((key) => (
              <MeasureCard
                key={key}
                measure={key}
                summary={summaries[key]}
                lastYear={previousSummaries ? previousSummaries[key] : null}
              />
            ))}
          </div>

          <div className="mt-5">
            <ChartCard
              title={`In time, by the ${filters.by} they asked`}
              description={`${plural(requests.length, "request")}. Each point shows the share of requests whose result is known.`}
            >
              {requests.length === 0 ? (
                <EmptyChart>No requests in these dates.</EmptyChart>
              ) : (
                <>
                  <Legend
                    series={inTimeMeasureKeys.map((key) => ({
                      key,
                      label: inTimeMeasures[key].label,
                      color: lineColors[key],
                    }))}
                  />
                  <div className="mt-4 h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={rows} style={chartFont} margin={{ top: 12, right: 12 }}>
                        <CartesianGrid vertical={false} stroke="var(--border)" />
                        <XAxis
                          dataKey="label"
                          tick={axisTick}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={8}
                        />
                        <YAxis
                          domain={[0, 100]}
                          ticks={[0, 25, 50, 75, 100]}
                          tickFormatter={(value: number) => `${value}%`}
                          tick={axisTick}
                          axisLine={false}
                          tickLine={false}
                          width={40}
                        />
                        <Tooltip
                          content={({ active, payload, label }) => {
                            const row = payload?.[0]?.payload as Row | undefined;
                            if (!active || !row) return null;
                            return (
                              <ChartTip
                                title={row.inProgress ? `${String(label)}, in progress` : String(label)}
                                rows={inTimeMeasureKeys.map((key) => ({
                                  label: inTimeMeasures[key].label,
                                  value: rateWithCount(row.measures[key]),
                                  color: lineColors[key],
                                }))}
                              />
                            );
                          }}
                        />
                        {inTimeMeasureKeys.map((key) => (
                          <Line
                            key={key}
                            type="linear"
                            dataKey={key}
                            name={inTimeMeasures[key].label}
                            stroke={lineColors[key]}
                            strokeWidth={2}
                            dot={(props: { cx?: number; cy?: number; index?: number; payload?: Row }) =>
                              props.cx == null || props.cy == null ? (
                                <g key={`${key}-${props.index}`} />
                              ) : (
                                <circle
                                  key={`${key}-${props.index}`}
                                  cx={props.cx}
                                  cy={props.cy}
                                  r={props.payload?.inProgress ? 4 : 3}
                                  fill={props.payload?.inProgress ? "var(--card)" : lineColors[key]}
                                  stroke={lineColors[key]}
                                  strokeWidth={2}
                                />
                              )
                            }
                            connectNulls
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  {inProgressRow ? (
                    <p className="mt-2 text-center text-muted-foreground text-xs">
                      The hollow points are this {filters.by}, which is still in
                      progress: more of its requests are counted as their limits pass.
                    </p>
                  ) : null}

                  <div className="mt-6 overflow-x-auto">
                    <Table className="min-w-[40rem]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{filters.by === "week" ? "Week of" : filters.by === "month" ? "Month" : "Quarter"}</TableHead>
                          <TableHead className="text-right">Requests</TableHead>
                          {inTimeMeasureKeys.map((key) => (
                            <TableHead key={key} className="text-right">
                              {inTimeMeasures[key].label}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reversedRows.map((row) => (
                          <TableRow key={row.key}>
                            <TableCell>
                              <span className="flex items-center gap-2">
                                {row.label}
                                {row.inProgress ? (
                                  <Badge variant="secondary">In progress</Badge>
                                ) : null}
                              </span>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{row.requests}</TableCell>
                            {inTimeMeasureKeys.map((key) => (
                              <TableCell key={key} className="text-right tabular-nums">
                                {rateWithCount(row.measures[key])}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}
