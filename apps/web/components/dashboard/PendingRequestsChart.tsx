"use client";

import { usePageState } from "@/lib/dashboard/session";
import { ChartBarIcon, Table2Icon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import {
  ChartBarList,
  ChartBarRow,
  ChartCard,
  ChartState,
  ChartToggle,
  Legend,
  useOpenRow,
} from "@/components/dashboard/insights/charts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getFollowUpStage } from "@/lib/dashboard/follow-up-utils";
import type { PendingRequestChartItem } from "@/lib/dashboard/types";
import { followUpStates, stages as stageTerms } from "@/lib/dashboard/terms";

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
  const openRow = useOpenRow();
  const { series: stages, description } = views[view];
  const rows = people ? buildRows(people, view) : [];
  const max = Math.max(1, ...rows.map((row) => row.total));
  const legend = stages.map((stage) => ({ key: stage.id, label: stage.label, color: stage.color }));

  return (
    <ChartCard
      title="Pending requests by group"
      description={description}
      action={
        rows.length > 0 ? (
          <>
            <ChartToggle
              label="Show pending requests"
              value={view}
              onValueChange={(next) => {
                snapshot();
                openRow.close();
                setView(next);
              }}
              options={(Object.keys(views) as PendingChartView[]).map((key) => ({
                value: key,
                label: views[key].label,
              }))}
            />
            <ChartToggle
              label="View as"
              value={showTable ? "table" : "chart"}
              onValueChange={(next) => setShowTable(next === "table")}
              className="max-sm:grow-0"
              options={[
                { value: "chart", label: <ChartBarIcon aria-hidden />, ariaLabel: "View as chart" },
                { value: "table", label: <Table2Icon aria-hidden />, ariaLabel: "View as table" },
              ]}
            />
          </>
        ) : null
      }
    >
      {hasError ? (
        <ChartState kind="error" title="We could not load the requests">
          Refresh to try again.
        </ChartState>
      ) : !people ? (
        <ChartState kind="loading" />
      ) : rows.length === 0 ? (
        <ChartState title="Nobody is waiting">
          Everyone who asked to join a group has been placed.
        </ChartState>
      ) : (
        <>
          <Legend series={legend} className="mb-3" />

          {showTable ? (
            <div className="overflow-x-auto rounded-xl border">
              <Table className="min-w-[560px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Group</TableHead>
                    {stages.map((stage) => (
                      <TableHead key={stage.id} className="text-right">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ background: stage.color }}
                          />
                          {stage.label}
                        </span>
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
                        <TableCell key={stage.id} className="text-right tabular-nums">
                          {row.counts[stage.id]}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-medium text-foreground tabular-nums">
                        {row.total}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <ChartBarList
              label={
                view === "stage"
                  ? "Pending requests by group and stage"
                  : "Pending requests by group and follow-up state"
              }
            >
              {rows.map((row) => (
                <ChartBarRow
                  key={row.name}
                  rowRef={register(row.name)}
                  label={row.name}
                  value={row.total}
                  max={max}
                  segments={stages.map((stage) => ({
                    key: stage.id,
                    label: stage.label,
                    value: row.counts[stage.id],
                    color: stage.color,
                  }))}
                  details={stages.map((stage) => ({
                    label: stage.label,
                    value: row.counts[stage.id],
                    color: stage.color,
                  }))}
                  open={openRow.isOpen(row.name)}
                  onOpenChange={openRow.toggle(row.name)}
                />
              ))}
            </ChartBarList>
          )}
        </>
      )}
    </ChartCard>
  );
}
