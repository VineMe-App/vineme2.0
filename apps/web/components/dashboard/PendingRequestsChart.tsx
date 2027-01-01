"use client";

import { usePageState } from "@/lib/dashboard/session";
import { ChartBarIcon, Table2Icon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { getFollowUpStage } from "@/lib/dashboard/follow-up-utils";
import type { PendingRequestChartItem } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { followUpStates, stages as stageTerms } from "@/lib/dashboard/terms";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export type PendingChartView = "stage" | "follow-up";

type Series = { id: string; label: string; color: string };

/** Stages in journey order, coloured from the chart palette. */
const stageSeries: Series[] = [
  { id: "not-reached", label: stageTerms.notContacted.label, color: "var(--chart-stage-1)" },
  { id: "reached-out", label: stageTerms.reachedOut.label, color: "var(--chart-stage-2)" },
  { id: "invited", label: stageTerms.spokenTo.label, color: "var(--chart-stage-3)" },
  { id: "attended", label: stageTerms.attended.label, color: "var(--chart-stage-4)" },
];

/** The three follow-up states, slipping first so red starts each bar. */
const followUpSeries: Series[] = [
  { id: "needs_attention", label: followUpStates.needsAttention.label, color: "var(--chart-needs-attention)" },
  { id: "on_track", label: followUpStates.onTrack.label, color: "var(--chart-on-track)" },
  { id: "needs_first_contact", label: followUpStates.needsFirstContact.label, color: "var(--chart-needs-first-contact)" },
];

const views: Record<
  PendingChartView,
  {
    label: string;
    description: string;
    series: Series[];
    seriesOf: (person: PendingRequestChartItem) => string;
  }
> = {
  stage: {
    label: "Stage",
    description: "Where each person waiting to join a group has got to.",
    series: stageSeries,
    seriesOf: getFollowUpStage,
  },
  "follow-up": {
    label: "Follow-up",
    description:
      "Which groups have requests slipping. The groups with the most needing attention are at the top.",
    series: followUpSeries,
    seriesOf: (person) => person.followUp,
  },
};

type GroupRow = {
  name: string;
  total: number;
  counts: Record<string, number>;
};

export function buildRows(
  people: PendingRequestChartItem[],
  view: PendingChartView,
): GroupRow[] {
  const { series, seriesOf } = views[view];
  const rows = new Map<string, GroupRow>();
  for (const person of people) {
    const row = rows.get(person.group) ?? {
      name: person.group,
      total: 0,
      counts: Object.fromEntries(series.map((item) => [item.id, 0])),
    };
    row.counts[seriesOf(person)] += 1;
    row.total += 1;
    rows.set(person.group, row);
  }
  const byName = (a: GroupRow, b: GroupRow) => a.name.localeCompare(b.name);
  return [...rows.values()].sort(
    view === "follow-up"
      ? (a, b) =>
          b.counts.needs_attention - a.counts.needs_attention ||
          b.total - a.total ||
          byName(a, b)
      : (a, b) => b.total - a.total || byName(a, b),
  );
}

/** Slides rows from where they were to their new places (FLIP), so a re-sort is easy to follow. */
function useRowReorder(trigger: unknown) {
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const before = useRef<Map<string, number> | null>(null);

  const snapshot = () => {
    before.current = new Map(
      [...rowRefs.current].map(([key, el]) => [key, el.getBoundingClientRect().top]),
    );
  };

  // Runs after each view change; the refs are read, not tracked.
  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    for (const [key, el] of rowRefs.current) {
      if (typeof el.animate !== "function") continue;
      for (const animation of el.getAnimations?.() ?? []) animation.cancel();
      const previous = from.get(key);
      if (previous === undefined) continue;
      const offset = previous - el.getBoundingClientRect().top;
      if (Math.abs(offset) < 1) continue;
      el.animate(
        [{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }],
        { duration: 240, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
    }
  }, [trigger]);

  const register = (key: string) => (el: HTMLElement | null) => {
    if (el) rowRefs.current.set(key, el);
    else rowRefs.current.delete(key);
  };

  return { snapshot, register };
}

function niceStep(max: number) {
  if (max <= 6) return 1;
  if (max <= 14) return 2;
  if (max <= 30) return 5;
  return 10;
}

export function PendingRequestsChart({
  people,
  hasError,
}: {
  people: PendingRequestChartItem[] | null;
  hasError: boolean;
}) {
  const [showTable, setShowTable] = usePageState("chart.showTable", false);
  const [view, setView] = usePageState<PendingChartView>("chart.view", "stage");
  const { snapshot, register } = useRowReorder(view);
  const { series: stages, description } = views[view];
  const rows = people ? buildRows(people, view) : [];
  const max = Math.max(1, ...rows.map((row) => row.total));
  const step = niceStep(max);
  const axisMax = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: axisMax / step + 1 }, (_, i) => i * step);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Pending requests by group</CardTitle>
        <CardDescription>{description}</CardDescription>
        {rows.length > 0 ? (
          <CardAction className="flex flex-wrap items-center justify-end gap-2">
            <Tabs
              value={view}
              onValueChange={(next) => {
                snapshot();
                setView(next as PendingChartView);
              }}
            >
              <TabsList aria-label="Show pending requests">
                {(Object.keys(views) as PendingChartView[]).map((key) => (
                  <TabsTab key={key} value={key}>
                    {views[key].label}
                  </TabsTab>
                ))}
              </TabsList>
            </Tabs>
            <Tabs
              value={showTable ? "table" : "chart"}
              onValueChange={(next) => setShowTable(next === "table")}
            >
              <TabsList aria-label="View as">
                <TabsTab value="chart" aria-label="View as chart" title="View as chart">
                  <ChartBarIcon aria-hidden />
                </TabsTab>
                <TabsTab value="table" aria-label="View as table" title="View as table">
                  <Table2Icon aria-hidden />
                </TabsTab>
              </TabsList>
            </Tabs>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardPanel>
        {hasError ? (
          <Alert variant="error" className="">
            <AlertTitle>We could not load the requests</AlertTitle>
            <AlertDescription>Refresh to try again.</AlertDescription>
          </Alert>
        ) : !people ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground">
            No pending requests. Everyone who asked to join a group has been
            placed.
          </p>
        ) : (
          <>
            <ul
              className="mb-4 flex flex-wrap gap-x-5 gap-y-2"
              aria-label="Legend"
            >
              {stages.map((stage) => (
                <li
                  key={stage.id}
                  className="flex items-center gap-2 text-sm text-foreground"
                >
                  <span
                    aria-hidden
                    className="size-3 shrink-0 rounded-full"
                    style={{ background: stage.color }}
                  />
                  {stage.label}
                </li>
              ))}
            </ul>

            {showTable ? (
              <div className="overflow-x-auto rounded-xl border">
                <Table className="min-w-[560px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Group</TableHead>
                      {stages.map((stage) => (
                        <TableHead key={stage.id} className="text-right">
                          {stage.label}
                        </TableHead>
                      ))}
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.name}>
                        <TableCell className="font-medium text-foreground">
                          {row.name}
                        </TableCell>
                        {stages.map((stage) => (
                          <TableCell key={stage.id} className="text-right">
                            {row.counts[stage.id]}
                          </TableCell>
                        ))}
                        <TableCell className="text-right font-medium text-foreground">
                          {row.total}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div
                role="group"
                aria-label={
                  view === "stage"
                    ? "Pending requests by group and stage"
                    : "Pending requests by group and follow-up state"
                }
              >
                <div className="space-y-0">
                  {rows.map((row) => {
                    const visible = stages.filter(
                      (stage) => row.counts[stage.id] > 0,
                    );
                    return (
                      <div
                        key={row.name}
                        ref={register(row.name)}
                        className="grid grid-cols-[minmax(6rem,14rem)_1fr_2rem] items-center gap-3"
                      >
                        <p
                          className="truncate py-2 text-right text-muted-foreground text-sm"
                          title={row.name}
                        >
                          {row.name}
                        </p>
                        <div className="relative flex h-9 items-center">
                          {ticks.map((tick) => (
                            <span
                              key={tick}
                              aria-hidden
                              className="absolute inset-y-0 w-px bg-border"
                              style={{ left: `${(tick / axisMax) * 100}%` }}
                            />
                          ))}
                          <div
                            className="relative flex h-5 gap-0.5"
                            style={{ width: `${(row.total / axisMax) * 100}%` }}
                          >
                            {visible.map((stage, index) => {
                              const count = row.counts[stage.id];
                              const isLast = index === visible.length - 1;
                              return (
                                <div
                                  key={stage.id}
                                  tabIndex={0}
                                  role="img"
                                  aria-label={`${row.name}, ${stage.label}: ${count} ${
                                    count === 1 ? "request" : "requests"
                                  }`}
                                  className={cn(
                                    "group/seg relative h-full outline-none transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                                    isLast && "rounded-r-[4px]",
                                  )}
                                  style={{
                                    flexGrow: count,
                                    flexBasis: 0,
                                    background: stage.color,
                                  }}
                                >
                                  <span
                                    role="tooltip"
                                    className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border bg-popover px-3 py-2 text-popover-foreground text-xs shadow-md group-hover/seg:block group-focus-visible/seg:block"
                                  >
                                    <span className="block text-muted-foreground">
                                      {row.name}
                                    </span>
                                    <span className="mt-1 flex items-center gap-2">
                                      <span
                                        aria-hidden
                                        className="h-0.5 w-3 rounded-full"
                                        style={{ background: stage.color }}
                                      />
                                      <span className="font-medium text-foreground text-sm">
                                        {count}
                                      </span>
                                      <span>{stage.label}</span>
                                    </span>
                                    <span className="mt-1 block text-muted-foreground">
                                      {row.total} pending in this group
                                    </span>
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                          <span
                            className="absolute text-foreground text-sm"
                            style={{
                              left: `calc(${(row.total / axisMax) * 100}% + 0.5rem)`,
                            }}
                          >
                            {row.total}
                          </span>
                        </div>
                        <span aria-hidden />
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-[minmax(6rem,14rem)_1fr_2rem] gap-3">
                  <span aria-hidden />
                  <div className="relative mt-1 h-5 border-t">
                    {ticks.map((tick) => (
                      <span
                        key={tick}
                        className="absolute -translate-x-1/2 pt-1 text-muted-foreground text-xs"
                        style={{ left: `${(tick / axisMax) * 100}%` }}
                      >
                        {tick}
                      </span>
                    ))}
                  </div>
                  <span aria-hidden />
                </div>
                <p className="mt-6 text-center text-muted-foreground text-xs">
                  Pending requests
                </p>
              </div>
            )}
          </>
        )}
      </CardPanel>
    </Card>
  );
}
