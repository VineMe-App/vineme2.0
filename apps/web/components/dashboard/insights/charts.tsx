"use client";

import { ChevronDownIcon } from "lucide-react";
import {
  useId,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from "recharts";
import {
  Card,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import type { Period } from "@/lib/dashboard/insights-filters";
import type { PeriodRow } from "@/lib/dashboard/insights-measures";
import { cn } from "@/lib/utils";

export const chartFont = { fontFamily: "inherit" } as const;
export const axisTick = { fill: "var(--muted-foreground)", fontSize: 12 };

/** Archived, in every chart. */
export const archivedColor = "var(--chart-archived)";
/** No requests. Looks close to Spoken to, so never put both in one chart. */
export const noRequestsColor = "var(--chart-no-requests)";

export interface Series<K extends string = string> {
  key: K;
  label: string;
  color: string;
  /** Shown after the label in a legend, such as "41 · 48%". */
  count?: ReactNode;
}

/** Below Tailwind's `sm` (40rem): a phone. */
const PHONE_QUERY = "(max-width: 39.999rem)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Whether a media query matches. False on the server and before hydration. */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}

export const usePhone = () => useMediaQuery(PHONE_QUERY);
export const useReducedMotion = () => useMediaQuery(REDUCED_MOTION_QUERY);

/**
 * A chart's card. The action (toggles) sits to the right of the title on
 * wider screens and wraps under the description on a phone.
 */
export function ChartCard({
  title,
  description,
  action,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="text-xl">{title}</CardTitle>
          {description ? (
            <CardDescription className="text-pretty">{description}</CardDescription>
          ) : null}
        </div>
        {action ? (
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            {action}
          </div>
        ) : null}
      </CardHeader>
      <CardPanel className="flex flex-1 flex-col">{children}</CardPanel>
    </Card>
  );
}

export interface ChartOption<T extends string> {
  value: T;
  label: ReactNode;
  /** For icon-only options. */
  ariaLabel?: string;
}

/**
 * A chart's switch, such as Stage / Follow-up or chart / table. 44px tall on
 * a phone, where it stretches to the card's width; the picked option is
 * brand pink.
 */
export function ChartToggle<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: ChartOption<T>[];
  /** What the switch changes, for screen readers. */
  label: string;
  className?: string;
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className={cn("max-sm:grow", className)}
    >
      <TabsList
        aria-label={label}
        className="max-sm:w-full *:data-[slot=tab-indicator]:hidden"
      >
        {options.map((option) => (
          <TabsTab
            key={option.value}
            value={option.value}
            aria-label={option.ariaLabel}
            title={option.ariaLabel}
            className="max-sm:h-11 data-active:bg-primary data-active:text-primary-foreground data-active:hover:text-primary-foreground"
          >
            {option.label}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  );
}

/**
 * What a chart shows when it has nothing to draw: nothing in the dates
 * (a short heading and a sentence), still loading (still grey shapes) or
 * a failed load (an error `Alert`, as for other load errors).
 */
export function ChartState({
  kind = "empty",
  title,
  children,
}: {
  kind?: "empty" | "loading" | "error";
  title?: ReactNode;
  children?: ReactNode;
}) {
  if (kind === "loading") {
    return (
      <div aria-busy className="flex flex-col gap-4 py-2" role="status">
        <span className="sr-only">Loading</span>
        {[72, 56, 40].map((width) => (
          <div key={width} aria-hidden className="flex flex-col gap-2">
            <span className="h-3 w-1/3 rounded-sm bg-muted" />
            <span
              className="h-3.5 rounded-[3px] bg-muted"
              style={{ width: `${width}%` }}
            />
          </div>
        ))}
      </div>
    );
  }
  if (kind === "error") {
    return (
      <Alert variant="error">
        {title ? <AlertTitle>{title}</AlertTitle> : null}
        {children ? <AlertDescription>{children}</AlertDescription> : null}
      </Alert>
    );
  }
  return (
    <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-1 py-6 text-center text-pretty">
      {title ? <p className="font-semibold text-foreground">{title}</p> : null}
      {children ? (
        <p className="max-w-sm text-muted-foreground text-sm">{children}</p>
      ) : null}
    </div>
  );
}

/** One line per series, for a tooltip or a tapped bar's numbers. */
export interface ChartTipRow {
  label: string;
  value: ReactNode;
  color?: string;
}

/** A floating tooltip, for hover on a desktop. */
export function ChartTip({ title, rows }: { title: string; rows: ChartTipRow[] }) {
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-foreground">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="mt-1 flex items-center gap-2">
          {row.color ? (
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: row.color }}
            />
          ) : null}
          <span className="text-muted-foreground">{row.label}</span>
          <span className="font-medium text-foreground">{row.value}</span>
        </p>
      ))}
    </div>
  );
}

/**
 * A tapped bar's numbers, shown in place under it (or under the chart)
 * rather than floating under a finger. Big enough to read on a phone.
 */
export function ChartTipPanel({
  id,
  title,
  aside,
  rows,
  className,
}: {
  id?: string;
  title?: ReactNode;
  /** On the right of the title, such as "24 people". */
  aside?: ReactNode;
  rows: ChartTipRow[];
  className?: string;
}) {
  return (
    <div id={id} className={cn("rounded-xl bg-muted p-3 text-sm", className)}>
      {title || aside ? (
        <p className="mb-1 flex items-baseline justify-between gap-3">
          <span className="font-semibold text-foreground">{title}</span>
          {aside ? (
            <span className="font-semibold text-foreground tabular-nums">{aside}</span>
          ) : null}
        </p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2">
            {row.color ? (
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: row.color }}
              />
            ) : null}
            <span className="min-w-0 flex-1 text-muted-foreground">{row.label}</span>
            <span className="font-semibold text-foreground tabular-nums">{row.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Says who and when a tab counts, so every number says what it counts. */
export function Scope({ children }: { children: ReactNode }) {
  return <p className="mt-2 max-w-2xl text-pretty text-muted-foreground text-sm">{children}</p>;
}

export function TabHeading({ children }: { children: ReactNode }) {
  return <h2 className="font-heading text-2xl font-bold">{children}</h2>;
}

export function Legend({ series, className }: { series: Series[]; className?: string }) {
  return (
    <ul
      className={cn("flex flex-wrap gap-x-4 gap-y-1", className)}
      aria-label="Legend"
    >
      {series.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5 text-sm">
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full"
            style={{ background: item.color }}
          />
          <span className="text-muted-foreground">{item.label}</span>
          {item.count != null ? (
            <span className="text-muted-foreground tabular-nums">{item.count}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export interface BarSegment {
  key: string;
  label: string;
  value: number;
  color: string;
}

/**
 * One row of a bar chart: the name, value and an optional count on one line,
 * over a full-width bar, so the bar keeps its room on a phone. The bar is
 * one colour on a muted track, or stacked series with 2px gaps. Give it
 * `details` and the row opens its numbers in place when tapped.
 */
export function ChartBarRow({
  label,
  labelExtra,
  value,
  count,
  segments,
  max,
  track = false,
  note,
  details,
  open = false,
  onOpenChange,
  rowRef,
}: {
  label: string;
  /** Beside the name, such as a badge. */
  labelExtra?: ReactNode;
  /** The bold figure, such as "90%" or a total. */
  value: ReactNode;
  /** A muted figure after it, such as "9 of 10". */
  count?: ReactNode;
  segments: BarSegment[];
  /** The value a full-width bar stands for. */
  max: number;
  /** Draw the muted track behind the bar, for rates out of 100. */
  track?: boolean;
  /** A line under the bar, such as why a group's figure needs care. */
  note?: ReactNode;
  /** The numbers to show when the row is tapped. */
  details?: ChartTipRow[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  rowRef?: Ref<HTMLLIElement>;
}) {
  const panelId = useId();
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const shown = segments.filter((segment) => segment.value > 0);
  const width = max > 0 ? Math.min(100, (total / max) * 100) : 0;
  const expandable = Boolean(details?.length && onOpenChange);

  const line = (
    <span className="flex items-baseline gap-2 text-sm">
      <span className="min-w-0 flex-1 truncate text-foreground" title={label}>
        {label}
      </span>
      {labelExtra ? <span className="shrink-0 self-center">{labelExtra}</span> : null}
      <span className="shrink-0 font-semibold text-foreground tabular-nums">{value}</span>
      {count != null ? (
        <span className="shrink-0 text-muted-foreground tabular-nums">{count}</span>
      ) : null}
      {expandable ? (
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 self-center text-muted-foreground transition-transform motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      ) : null}
    </span>
  );

  const bar = (
    <span
      aria-hidden
      className={cn("mt-1.5 flex h-3.5 w-full rounded-[3px]", track && "bg-muted")}
    >
      <span
        className="flex h-full gap-0.5 transition-[width] duration-500 motion-reduce:transition-none"
        style={{ width: `${width}%` }}
      >
        {shown.map((segment) => (
          <span
            key={segment.key}
            data-segment={segment.key}
            className="h-full rounded-[3px]"
            style={{ flexGrow: segment.value, flexBasis: 0, background: segment.color }}
          />
        ))}
      </span>
    </span>
  );

  return (
    <li ref={rowRef} className="border-t first:border-t-0">
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => onOpenChange?.(!open)}
          className="block w-full rounded-md py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {line}
          {bar}
        </button>
      ) : (
        <div className="py-2.5">
          {line}
          {bar}
        </div>
      )}
      {note ? <p className="-mt-1 pb-2.5 text-muted-foreground text-xs">{note}</p> : null}
      {expandable && open && details ? (
        <ChartTipPanel id={panelId} rows={details} className="mb-2.5" />
      ) : null}
    </li>
  );
}

/** A list of `ChartBarRow`s. */
export function ChartBarList({
  label,
  children,
}: {
  /** What the chart shows, for screen readers. */
  label: string;
  children: ReactNode;
}) {
  return (
    <ul aria-label={label} className="flex flex-col">
      {children}
    </ul>
  );
}

/** Keeps one row of a chart open at a time. */
export function useOpenRow() {
  const [openRow, setOpenRow] = useState<string | null>(null);
  return {
    isOpen: (key: string) => openRow === key,
    toggle: (key: string) => (next: boolean) => setOpenRow(next ? key : null),
    close: () => setOpenRow(null),
  };
}

/** "Sep 2026" → "Sep" on a phone, so every month fits under its bar. */
export function shortPeriodLabel(label: string, period: Period) {
  return period === "month" ? label.split(" ")[0] : label;
}

/** Narrower than this and a bar's total would run into its neighbours. */
const MIN_TOTAL_WIDTH = 18;
/** The gap between stacked colours, as in DESIGN.md. */
const STACK_GAP = 2;

/**
 * One segment of a stacked bar. Only the highest segment with anything in it
 * gets the rounded top and the total, so every bar looks the same whichever
 * series is on top. Every segment above the lowest leaves a 2px gap below it.
 */
function StackSegment<K extends string>({
  seriesKey,
  stackOrder,
  ...props
}: BarShapeProps & { seriesKey: K; stackOrder: readonly K[] }) {
  const row = props.payload as PeriodRow<K>;
  const filled = stackOrder.filter((key) => row[key] > 0);
  const isTop = filled[filled.length - 1] === seriesKey;
  const isBottom = filled[0] === seriesKey;
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  const height = Number(props.height ?? 0);
  const gap = !isBottom && height > STACK_GAP ? STACK_GAP : 0;

  return (
    <g>
      <Rectangle
        {...props}
        height={height - gap}
        radius={isTop ? [3, 3, 0, 0] : 0}
      />
      {isTop && width >= MIN_TOTAL_WIDTH ? (
        <text
          x={x + width / 2}
          y={y - 8}
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize={12}
        >
          {row.total}
        </text>
      ) : null}
    </g>
  );
}

/** The band behind a picked bar. */
function PickedBand({
  picked,
  ...props
}: BarShapeProps & { picked: number | null; index?: number }) {
  if (picked === null || props.index !== picked) return <g />;
  const { x, y, width, height } = props;
  return (
    <rect
      x={Number(x) - 4}
      y={Number(y)}
      width={Number(width) + 8}
      height={Number(height)}
      rx={4}
      fill="var(--accent)"
    />
  );
}

/** Keyboard focus shows on a chart; a tap or click doesn't outline it. */
export const chartSurfaceClass =
  "[&_.recharts-surface]:outline-none [&_.recharts-surface_g]:outline-none [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring";

/**
 * Picks the week, month or quarter nearest a tap or click anywhere in the
 * chart, not only on a bar or point, so a finger doesn't have to land on a
 * thin bar. Tapping the picked one again closes it. A drag (scrolling the
 * page) picks nothing.
 */
export function usePickColumn({
  count,
  plotLeft,
  plotRight,
  points = false,
}: {
  count: number;
  /** Pixels from the chart's left edge to the plot (margin + y-axis). */
  plotLeft: number;
  /** Pixels from the chart's right edge to the plot. */
  plotRight: number;
  /** Line charts put a point on each end; bar charts give each bar a band. */
  points?: boolean;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const valid = picked !== null && picked < count ? picked : null;

  const handlers = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) =>
      setStart({ x: event.clientX, y: event.clientY }),
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      if (!start || count === 0) return;
      const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      setStart(null);
      if (moved > 10) return;
      const box = event.currentTarget.getBoundingClientRect();
      const width = box.width - plotLeft - plotRight;
      if (width <= 0) return;
      const x = Math.min(Math.max(event.clientX - box.left - plotLeft, 0), width);
      const index = points
        ? Math.round((x / width) * Math.max(count - 1, 0))
        : Math.min(count - 1, Math.floor((x / width) * count));
      setPicked((current) => (current === index ? null : index));
    },
  };

  return { picked: valid, handlers };
}

/** A count per week, month or quarter, stacked by series, with the total on top. */
export function StackedPeriodChart<K extends string>({
  rows,
  series,
  period,
  unit,
}: {
  rows: PeriodRow<K>[];
  series: Series<K>[];
  period: Period;
  /** What a bar counts, for the tooltip total: "People" or "Requests". */
  unit: string;
}) {
  const phone = usePhone();
  const reducedMotion = useReducedMotion();
  // No left margin, the 28px y-axis, and no right margin.
  const { picked, handlers } = usePickColumn({
    count: rows.length,
    plotLeft: 28,
    plotRight: 0,
  });
  const order = series.map((item) => item.key);
  const inProgressRow = rows.find((row) => row.inProgress);
  const pickedRow = picked !== null ? rows[picked] : undefined;

  const titleOf = (row: PeriodRow<K>) =>
    `${period === "week" ? "Week of " : ""}${row.label}${row.inProgress ? ", in progress" : ""}`;
  // Top of the stack first, as the colours read from the top down.
  const rowsOf = (row: PeriodRow<K>) =>
    [...series].reverse().map((item) => ({
      label: item.label,
      value: row[item.key],
      color: item.color,
    }));

  return (
    <>
      <Legend series={series} />
      <div className={cn("mt-4 h-72 cursor-pointer", chartSurfaceClass)} {...handlers}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            style={chartFont}
            margin={{ top: 28, right: 0, left: 0, bottom: 0 }}
            barCategoryGap={phone ? "15%" : "10%"}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              minTickGap={phone ? 4 : 8}
              tickFormatter={(label: string) =>
                phone ? shortPeriodLabel(label, period) : label
              }
            />
            <YAxis
              allowDecimals={false}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              width={28}
            />
            {phone ? null : (
              <Tooltip
                cursor={{ fill: "var(--accent)", opacity: 0.4 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as PeriodRow<K> | undefined;
                  if (!active || !row) return null;
                  return (
                    <ChartTip
                      title={titleOf(row)}
                      rows={[...rowsOf(row), { label: unit, value: row.total }]}
                    />
                  );
                }}
              />
            )}
            {series.map((item, index) => (
              <Bar
                key={item.key}
                dataKey={item.key}
                name={item.label}
                stackId="total"
                fill={item.color}
                maxBarSize={40}
                isAnimationActive={!reducedMotion}
                background={
                  index === 0
                    ? (props: BarShapeProps & { index?: number }) => (
                        <PickedBand {...props} picked={picked} />
                      )
                    : undefined
                }
                shape={(props: BarShapeProps) => (
                  <StackSegment {...props} seriesKey={item.key} stackOrder={order} />
                )}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {pickedRow ? (
        <ChartTipPanel
          className="mt-3"
          title={titleOf(pickedRow)}
          aside={`${pickedRow.total} ${unit.toLowerCase()}`}
          rows={rowsOf(pickedRow)}
        />
      ) : phone ? (
        <p className="mt-2 text-center text-muted-foreground text-xs">
          Tap a bar for its numbers.
        </p>
      ) : null}
      {inProgressRow ? (
        <p className="mt-2 text-center text-muted-foreground text-xs">
          {period === "week" ? "The week of " : ""}
          {inProgressRow.label} is still in progress, so its numbers can change.
        </p>
      ) : null}
    </>
  );
}
