'use client';

import { ArrowDownIcon, ArrowUpIcon, XIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  describeRange,
  type DateRange,
  type InsightsFilters,
} from '@/lib/dashboard/insights-filters';
import {
  aggregateGroupRows,
  inTimeMeasureKeys,
  isBelowChurch,
  plural,
  SMALL_GROUP_REQUESTS,
  wholeChurchRow,
  type GroupSummaryRow,
} from '@/lib/dashboard/insights-measures';
import type { InTimeMeasure, InsightsData } from '@/lib/dashboard/types';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipPopup, TooltipTrigger } from '@/components/ui/tooltip';
import {
  followUpStates,
  groupsScorecard,
  groupTerms,
  inTimeMeasures,
  needsAttentionAfter,
} from '@/lib/dashboard/terms';
import { ChartCard, EmptyChart, Legend, Scope, TabHeading } from './charts';
import {
  CardFrame,
  CardFrameDescription,
  CardFrameHeader,
  CardFrameTitle,
} from '@/components/ui/card';
import { HowCounted, KeyItem, rateWithCount } from './TeamTab';

type CountColumn = 'requests' | 'members' | 'needsAttention';
type Column = 'name' | CountColumn | InTimeMeasure;

type GroupRow = GroupSummaryRow;

/** Headings stay short: anything more goes on a smaller second line. */
const countColumns: { key: CountColumn; label: string; hint?: string }[] = [
  { key: 'requests', label: 'Requests' },
  { key: 'members', label: groupTerms.members.label },
  { key: 'needsAttention', label: followUpStates.needsAttention.label },
];

function valueOf(row: GroupRow, column: Column): number | string | null {
  if (column === 'name') return row.name;
  if (
    column === 'requests' ||
    column === 'members' ||
    column === 'needsAttention'
  ) {
    return row[column];
  }
  return row.measures[column].rate;
}

/** Two-line headings, lined up along the bottom. */
const headClass = 'h-auto py-2 text-right align-bottom';

type Flag = 'needsAttention' | 'belowChurch';

// The card table paints every cell with `bg-card`, so tints mix the tint
// into the card colour and win with `!`, rather than sitting on top of it.
const flagStyles: Record<Flag, { cell: string; dot: string }> = {
  needsAttention: {
    cell: 'bg-[color-mix(in_srgb,var(--card),var(--destructive)_8%)]!',
    dot: 'bg-destructive',
  },
  belowChurch: {
    cell: 'bg-[color-mix(in_srgb,var(--card),var(--warning)_10%)]!',
    dot: 'bg-warning',
  },
};

/** The Whole church row, set apart from the groups. */
const churchRowClass =
  'font-medium [&>td]:bg-[color-mix(in_srgb,var(--card),var(--muted)_60%)]!';

/**
 * One number per cell. A cell worth a look is tinted, with a dot, and says
 * why in words on hover and to screen readers ("Below church average").
 */
function Cell({
  children,
  detail,
  flag,
  reason,
  className,
}: {
  children: React.ReactNode;
  /** A second, smaller line, such as "11 of 18". */
  detail?: string;
  flag?: Flag;
  /** Why the cell is tinted, in plain words. */
  reason?: string;
  className?: string;
}) {
  const content = (
    <span className="inline-flex flex-col items-end">
      <span className="inline-flex items-center gap-1.5">
        {flag ? (
          <span
            aria-hidden
            className={cn('size-2 shrink-0 rounded-full', flagStyles[flag].dot)}
          />
        ) : null}
        {children}
      </span>
      {detail ? (
        <span className="text-muted-foreground text-xs">{detail}</span>
      ) : null}
      {flag && reason ? <span className="sr-only">{reason}</span> : null}
    </span>
  );

  return (
    <TableCell
      className={cn(
        'text-right align-top tabular-nums',
        flag && flagStyles[flag].cell,
        className
      )}
    >
      {flag && reason ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <span
                tabIndex={0}
                className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            }
          >
            {content}
          </TooltipTrigger>
          <TooltipPopup>{reason}</TooltipPopup>
        </Tooltip>
      ) : (
        content
      )}
    </TableCell>
  );
}

/** A small copy of a table cell, tinted as in the table. */
function Sample({
  children,
  flag,
  className,
}: {
  children: React.ReactNode;
  flag?: Flag;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex w-full items-center justify-end gap-1.5 rounded-md border px-2 py-1 text-foreground tabular-nums',
        flag && flagStyles[flag].cell,
        className
      )}
    >
      {flag ? (
        <span
          className={cn('size-2 shrink-0 rounded-full', flagStyles[flag].dot)}
        />
      ) : null}
      {children}
    </span>
  );
}

function SortHeading({
  label,
  hint,
  column,
  sort,
  onSort,
  align = 'right',
}: {
  label: string;
  /** A smaller second line, such as "within 6 days". */
  hint?: string;
  column: Column;
  sort: { column: Column; descending: boolean };
  onSort: (column: Column) => void;
  align?: 'left' | 'right';
}) {
  const active = sort.column === column;
  const Arrow = sort.descending ? ArrowDownIcon : ArrowUpIcon;
  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className={cn(
        'inline-flex items-center gap-1 font-medium hover:text-foreground',
        align === 'right' && 'flex-row-reverse text-right',
        active ? 'text-foreground' : 'text-muted-foreground'
      )}
      aria-label={`Sort by ${hint ? `${label} ${hint}` : label}`}
    >
      <span
        className={cn(
          'flex flex-col',
          align === 'right' ? 'items-end' : 'items-start'
        )}
      >
        <span>{label}</span>
        {hint ? (
          <span className="font-normal text-muted-foreground text-xs">
            {hint}
          </span>
        ) : null}
      </span>
      <Arrow
        aria-hidden
        className={cn('size-3.5 shrink-0', !active && 'invisible')}
      />
    </button>
  );
}

function MeasureChart({
  rows,
  measure,
}: {
  rows: GroupRow[];
  measure: InTimeMeasure;
}) {
  const shown = useMemo(
    () =>
      rows
        .filter((row) => row.measures[measure].rate !== null)
        .sort(
          (a, b) =>
            Number(b.measures[measure].rate) -
              Number(a.measures[measure].rate) ||
            b.measures[measure].judged - a.measures[measure].judged
        ),
    [rows, measure]
  );

  return (
    <ChartCard
      title={inTimeMeasures[measure].label}
      description={`By group, highest first. Paler bars have fewer than ${SMALL_GROUP_REQUESTS} requests in these dates.`}
    >
      {shown.length === 0 ? (
        <EmptyChart>No requests to count yet.</EmptyChart>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.map((row) => {
            const summary = row.measures[measure];
            return (
              <li
                key={row.id}
                className={cn(
                  'grid grid-cols-[minmax(6rem,12rem)_1fr_auto] items-center gap-3 text-sm',
                  row.small && 'opacity-50'
                )}
              >
                <span className="truncate">{row.name}</span>
                <span className="h-3 rounded-full bg-muted">
                  <span
                    className="block h-3 rounded-full transition-[width] duration-500"
                    style={{
                      width: `${summary.rate}%`,
                      background: 'var(--chart-stage-4)',
                    }}
                  />
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {rateWithCount(summary)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </ChartCard>
  );
}

function MeasureCell({
  summary,
  available,
  isBelow = false,
}: {
  summary: GroupSummaryRow['measures'][InTimeMeasure];
  available: boolean;
  isBelow?: boolean;
}) {
  if (!available) return <Cell>–</Cell>;
  if (summary.rate === null) {
    return <Cell className="text-muted-foreground">Not known yet</Cell>;
  }
  return (
    <Cell
      detail={`${summary.hits} of ${summary.judged}`}
      flag={isBelow ? 'belowChurch' : undefined}
      reason={isBelow ? groupsScorecard.belowChurchAverage.label : undefined}
    >
      {summary.rate}%
    </Cell>
  );
}

/**
 * Opens one measure as a bar chart across groups, under the table. Labelled
 * buttons, so it's clear they do something.
 */
// A muted pill with the picked measure in pink. One chart is always on show.
function ChartToggle({
  chart,
  onChange,
}: {
  chart: InTimeMeasure;
  onChange: (chart: InTimeMeasure) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground text-sm">Chart</span>
      <div
        role="group"
        aria-label="Chart by group"
        className="flex gap-1 rounded-xl bg-muted p-1"
      >
        {inTimeMeasureKeys.map((key) => (
          <Button
            key={key}
            size="sm"
            variant={chart === key ? 'default' : 'ghost'}
            aria-pressed={chart === key}
            aria-label={`Chart of ${inTimeMeasures[key].label.toLowerCase()} by group`}
            onClick={() => onChange(key)}
          >
            {inTimeMeasures[key].stage.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function GroupsTab({
  data,
  filters,
  range,
  onChange,
}: {
  data: InsightsData;
  filters: InsightsFilters;
  range: DateRange;
  onChange: (changes: Partial<InsightsFilters>) => void;
}) {
  const [sort, setSort] = useState<{ column: Column; descending: boolean }>({
    column: 'needsAttention',
    descending: true,
  });
  const [chart, setChart] = useState<InTimeMeasure>('reachedOut');
  const chartRef = useRef<HTMLDivElement>(null);

  // The chart sits under the table, which can be long: when someone switches
  // it, bring it into view. Not on first load, so the page opens at the top.
  const switchedChart = useRef(false);
  const showChart = (next: InTimeMeasure) => {
    if (next === chart) return;
    switchedChart.current = true;
    setChart(next);
  };
  useEffect(() => {
    if (!switchedChart.current) return;
    switchedChart.current = false;
    const reduce =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    chartRef.current?.scrollIntoView?.({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [chart]);

  const rangeStartMs = range.start ? range.start.getTime() : null;
  const rangeEndMs = range.end.getTime();

  const allRows = useMemo(
    () =>
      aggregateGroupRows(
        data.groups,
        data.requests,
        { who: filters.who },
        {
          start: rangeStartMs === null ? null : new Date(rangeStartMs),
          end: new Date(rangeEndMs),
        }
      ),
    [data.groups, data.requests, filters.who, rangeStartMs, rangeEndMs]
  );

  const church = useMemo(
    () =>
      wholeChurchRow(
        allRows,
        data.requests,
        { who: filters.who },
        {
          start: rangeStartMs === null ? null : new Date(rangeStartMs),
          end: new Date(rangeEndMs),
        }
      ),
    [allRows, data.requests, filters.who, rangeStartMs, rangeEndMs]
  );

  const selected = useMemo(
    () =>
      filters.group
        ? data.groups.find((group) => group.id === filters.group)
        : undefined,
    [data.groups, filters.group]
  );

  const rows = useMemo(
    () =>
      selected ? allRows.filter((row) => row.id === selected.id) : allRows,
    [allRows, selected]
  );

  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const left = valueOf(a, sort.column);
        const right = valueOf(b, sort.column);
        if (left === right) return a.name.localeCompare(b.name);
        // Groups with nothing to count go last whichever way it's sorted.
        if (left === null) return 1;
        if (right === null) return -1;
        const order =
          typeof left === 'string'
            ? left.localeCompare(String(right))
            : left - Number(right);
        return sort.descending ? -order : order;
      }),
    [rows, sort]
  );

  const onSort = (column: Column) =>
    setSort((current) =>
      current.column === column
        ? { column, descending: !current.descending }
        : { column, descending: column !== 'name' }
    );

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <TabHeading>How are our groups doing?</TabHeading>
        <HowCounted>
          <h3 className="font-medium">Reading this table</h3>
          <ul className="mt-2 space-y-2 text-muted-foreground">
            <KeyItem
              sample={
                <Sample className="bg-[color-mix(in_srgb,var(--card),var(--muted)_60%)] font-medium">
                  61%
                </Sample>
              }
            >
              <span className="font-medium text-foreground">
                {groupsScorecard.wholeChurch.label}
              </span>{' '}
              adds up every group. Its percentages are the church&apos;s own,
              the same as on the Team tab.
            </KeyItem>
            <KeyItem sample={<Sample flag="needsAttention">2</Sample>}>
              <span className="font-medium text-foreground">
                {followUpStates.needsAttention.label}
              </span>
              : the group has requests slipping right now.
            </KeyItem>
            <KeyItem sample={<Sample flag="belowChurch">48%</Sample>}>
              <span className="font-medium text-foreground">
                {groupsScorecard.belowChurchAverage.label}
              </span>
              : lower than the whole church&apos;s figure for that measure.
            </KeyItem>
          </ul>
          <ul className="mt-3 list-disc space-y-1 pl-4 text-muted-foreground">
            <li>
              Members and needs attention are as of today. Requests and the
              three measures count requests made in the dates you&apos;ve
              chosen.
            </li>
            <li>
              Groups with fewer than {SMALL_GROUP_REQUESTS} requests are greyed
              out and never marked below average, because small numbers swing a
              long way.
            </li>
          </ul>
        </HowCounted>
      </div>
      <Scope>
        Where leaders might welcome some support, not a league table. Requests
        made {describeRange(range)}
        {filters.who === 'newcomers' ? ' by newcomers' : ''}.
      </Scope>

      {filters.group ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span>
            Showing{' '}
            <strong className="font-medium">
              {selected?.name ?? "a group that isn't active"}
            </strong>
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange({ group: null })}
          >
            <XIcon aria-hidden />
            Show all groups
          </Button>
        </div>
      ) : null}

      {/* The same card and table layout as "Most open requests" on Overview. */}
      <CardFrame className="mt-6">
        <CardFrameHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardFrameTitle className="text-lg">
              How each group compares with the whole church
            </CardFrameTitle>
            <CardFrameDescription className="text-pretty">
              {plural(allRows.length, 'active group')}. Tinted cells are worth a
              look.
            </CardFrameDescription>
            <div className="mt-2">
              <Legend
                series={[
                  {
                    key: 'needsAttention',
                    label: followUpStates.needsAttention.label,
                    color: 'var(--destructive)',
                  },
                  {
                    key: 'belowChurch',
                    label: groupsScorecard.belowChurchAverage.label,
                    color: 'var(--warning)',
                  },
                ]}
              />
            </div>
          </div>
          {data.measuresAvailable ? (
            <ChartToggle chart={chart} onChange={showChart} />
          ) : null}
        </CardFrameHeader>
        <Table variant="card" className="min-w-[44rem]">
          <TableHeader>
            <TableRow>
              <TableHead className="h-auto py-2 align-bottom">
                <SortHeading
                  label="Group"
                  column="name"
                  sort={sort}
                  onSort={onSort}
                  align="left"
                />
              </TableHead>
              {countColumns.map((column) => (
                <TableHead key={column.key} className={headClass}>
                  <SortHeading
                    label={column.label}
                    hint={column.hint}
                    column={column.key}
                    sort={sort}
                    onSort={onSort}
                  />
                </TableHead>
              ))}
              {inTimeMeasureKeys.map((key) => (
                <TableHead key={key} className={headClass}>
                  <SortHeading
                    label={inTimeMeasures[key].stage.label}
                    hint={`within ${inTimeMeasures[key].limitDays} days`}
                    column={key}
                    sort={sort}
                    onSort={onSort}
                  />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className={churchRowClass}>
              <TableCell>{groupsScorecard.wholeChurch.label}</TableCell>
              {countColumns.map((column) => (
                <Cell key={column.key}>{church[column.key]}</Cell>
              ))}
              {inTimeMeasureKeys.map((key) => (
                <MeasureCell
                  key={key}
                  summary={church.measures[key]}
                  available={data.measuresAvailable}
                />
              ))}
            </TableRow>
            {sorted.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={1 + countColumns.length + inTimeMeasureKeys.length}
                  className="py-8 text-center text-muted-foreground"
                >
                  No active groups yet.
                </TableCell>
              </TableRow>
            ) : null}
            {sorted.map((row) => (
              <TableRow
                key={row.id}
                className={cn(row.small && 'text-muted-foreground')}
              >
                <TableCell className="font-medium">{row.name}</TableCell>
                {countColumns.map((column) => {
                  const attention =
                    column.key === 'needsAttention' && row.needsAttention > 0;
                  return (
                    <Cell
                      key={column.key}
                      flag={attention ? 'needsAttention' : undefined}
                      reason={
                        attention
                          ? `${row.needsAttention} ${needsAttentionAfter(row.needsAttention)}`
                          : undefined
                      }
                    >
                      {row[column.key]}
                    </Cell>
                  );
                })}
                {inTimeMeasureKeys.map((key) => (
                  <MeasureCell
                    key={key}
                    summary={row.measures[key]}
                    available={data.measuresAvailable}
                    isBelow={isBelowChurch(row, church, key)}
                  />
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardFrame>

      {data.measuresAvailable ? (
        <div ref={chartRef} className="mt-5 scroll-mt-24">
          <MeasureChart rows={allRows} measure={chart} />
        </div>
      ) : null}
    </div>
  );
}
