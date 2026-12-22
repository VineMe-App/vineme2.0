/**
 * Counting for the Insights tabs. The numbers themselves come from the
 * request and person views; this only filters them to the page's filters and
 * adds them up, so every tab counts the same way.
 */

import {
  inRange,
  periodBuckets,
  type DateRange,
  type InsightsFilters,
  type Period,
  type PeriodBucket,
} from "@/lib/dashboard/insights-filters";
import type {
  InTimeMeasure,
  InsightsGroup,
  InsightsRequest,
} from "@/lib/dashboard/types";

/**
 * Stage dates have only been recorded since 7 January 2026, so the Team
 * measures start from Q1 2026.
 */
export const STAGE_DATES_FROM = new Date(2026, 0, 1);

export const inTimeMeasureKeys: InTimeMeasure[] = ["reachedOut", "spokenTo", "attended"];

/** Groups with fewer requests than this in a period are greyed out in comparisons. */
export const SMALL_GROUP_REQUESTS = 5;

export function matchesAudience(
  isNewcomer: boolean,
  filters: Pick<InsightsFilters, "who">,
) {
  return filters.who === "everyone" || isNewcomer;
}

/** The range, starting no earlier than Q1 2026. */
export function fromStageDates(range: DateRange): DateRange {
  return {
    start:
      range.start && range.start > STAGE_DATES_FROM ? range.start : STAGE_DATES_FROM,
    end: range.end,
  };
}

/** The same dates a year earlier. */
export function yearBefore(range: DateRange): DateRange {
  const shift = (date: Date) =>
    new Date(date.getFullYear() - 1, date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
  return { start: range.start ? shift(range.start) : null, end: shift(range.end) };
}

export interface BucketBounds {
  starts: number[];
  ends: number[];
}

/** Pre-extracts numeric start/end timestamps from contiguous period buckets for binary search. */
export function extractBucketBounds(buckets: readonly PeriodBucket[]): BucketBounds {
  const starts = new Array<number>(buckets.length);
  const ends = new Array<number>(buckets.length);
  for (let i = 0; i < buckets.length; i++) {
    starts[i] = buckets[i].start.getTime();
    ends[i] = buckets[i].end.getTime();
  }
  return { starts, ends };
}

/** Binary search for the bucket index where starts[i] <= time < ends[i], or -1. */
export function findBucketIndex(bounds: BucketBounds, time: number): number {
  const { starts, ends } = bounds;
  if (starts.length === 0 || Number.isNaN(time)) return -1;
  let low = 0;
  let high = starts.length - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if (time < starts[mid]) {
      high = mid - 1;
    } else if (time >= ends[mid]) {
      low = mid + 1;
    } else {
      return mid;
    }
  }
  return -1;
}

export type PeriodRow<K extends string> = {
  key: string;
  label: string;
  inProgress: boolean;
  total: number;
} & Record<K, number>;

/** Items counted into each week, month or quarter of the range, split by series. */
export function countByPeriod<T, K extends string>(
  items: T[],
  dateOf: (item: T) => string,
  seriesOf: (item: T) => K | null,
  seriesKeys: readonly K[],
  range: DateRange,
  period: Period,
  now: Date,
): PeriodRow<K>[] {
  const n = items.length;
  const times = new Array<number>(n);
  let earliestTime = Infinity;
  let hasEarliest = false;
  for (let i = 0; i < n; i++) {
    const time = new Date(dateOf(items[i])).getTime();
    times[i] = time;
    if (!hasEarliest || time < earliestTime) {
      earliestTime = time;
      hasEarliest = true;
    }
  }
  const start = range.start ?? (hasEarliest ? new Date(earliestTime) : null);
  if (!start) return [];

  const buckets = periodBuckets(start, range.end, period, now);
  const rows = buckets.map((bucket) => {
    const row = {
      key: bucket.key,
      label: bucket.label,
      inProgress: bucket.inProgress,
      total: 0,
    } as PeriodRow<K>;
    for (const key of seriesKeys) (row as Record<string, unknown>)[key] = 0;
    return row;
  });

  const bounds = extractBucketBounds(buckets);
  for (let i = 0; i < n; i++) {
    const index = findBucketIndex(bounds, times[i]);
    if (index < 0) continue;
    const series = seriesOf(items[i]);
    if (!series) continue;
    const row = rows[index] as Record<string, number>;
    row[series] += 1;
    row.total += 1;
  }
  return rows;
}

const MS_PER_DAY = 864e5;

/** The UTC calendar day of a numeric epoch timestamp. */
function utcDayFromMs(ms: number) {
  return Math.floor(ms / MS_PER_DAY) * MS_PER_DAY;
}

/** The UTC calendar day of a timestamp, as the views count days. */
function utcDay(timestamp: string) {
  return utcDayFromMs(new Date(timestamp).getTime());
}

function dayNumber(isoDate: string) {
  if (
    isoDate.length === 10 &&
    isoDate.charCodeAt(4) === 45 &&
    isoDate.charCodeAt(7) === 45
  ) {
    return Date.UTC(
      Number(isoDate.slice(0, 4)),
      Number(isoDate.slice(5, 7)) - 1,
      Number(isoDate.slice(8, 10)),
    );
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export interface InTimeSummary {
  hits: number;
  /** Requests whose result is known: the count the rate is based on. */
  judged: number;
  /** Whole-number percentage, or null with nothing judged. */
  rate: number | null;
  /** Average days from the request to reaching the stage, among those that reached it. */
  averageDays: number | null;
  /** Requests that reached the stage, which the average is based on. */
  reached: number;
}

export interface MeasureCounters {
  hits: number;
  judged: number;
  reached: number;
  totalDays: number;
}

export type InTimeAccumulator = Record<InTimeMeasure, MeasureCounters>;

export function createInTimeAccumulator(): InTimeAccumulator {
  return {
    reachedOut: { hits: 0, judged: 0, reached: 0, totalDays: 0 },
    spokenTo: { hits: 0, judged: 0, reached: 0, totalDays: 0 },
    attended: { hits: 0, judged: 0, reached: 0, totalDays: 0 },
  };
}

/**
 * Accumulates all three InTimeMeasure counters for a single request,
 * computing its requestedAt UTC day at most once.
 */
export function accumulateInTime(
  acc: InTimeAccumulator,
  request: InsightsRequest,
  requestedMs?: number,
): void {
  let requestedDay: number | undefined;
  for (const measure of inTimeMeasureKeys) {
    const counters = acc[measure];
    const result = request.inTime[measure];
    if (result) {
      counters.judged += 1;
      if (result === "hit") counters.hits += 1;
    }
    const reachedOn = request.reachedOn[measure];
    if (reachedOn) {
      if (requestedDay === undefined) {
        requestedDay =
          requestedMs !== undefined
            ? utcDayFromMs(requestedMs)
            : utcDay(request.requestedAt);
      }
      counters.reached += 1;
      counters.totalDays += Math.max(
        0,
        Math.round((dayNumber(reachedOn) - requestedDay) / MS_PER_DAY),
      );
    }
  }
}

function finalizeMeasure(counters: MeasureCounters): InTimeSummary {
  const { hits, judged, reached, totalDays } = counters;
  return {
    hits,
    judged,
    rate: judged ? Math.round((hits / judged) * 100) : null,
    averageDays: reached ? Math.round((totalDays / reached) * 10) / 10 : null,
    reached,
  };
}

export function finalizeInTimeAccumulator(
  acc: InTimeAccumulator,
): Record<InTimeMeasure, InTimeSummary> {
  return {
    reachedOut: finalizeMeasure(acc.reachedOut),
    spokenTo: finalizeMeasure(acc.spokenTo),
    attended: finalizeMeasure(acc.attended),
  };
}

/** Computes all three InTimeMeasure summaries in a single pass over requests. */
export function summariseAllInTime(
  requests: readonly InsightsRequest[],
): Record<InTimeMeasure, InTimeSummary> {
  const acc = createInTimeAccumulator();
  for (let i = 0; i < requests.length; i++) {
    accumulateInTime(acc, requests[i]);
  }
  return finalizeInTimeAccumulator(acc);
}

export function summariseInTime(
  requests: InsightsRequest[],
  measure: InTimeMeasure,
): InTimeSummary {
  let hits = 0;
  let judged = 0;
  let reached = 0;
  let totalDays = 0;
  for (const request of requests) {
    const result = request.inTime[measure];
    if (result) {
      judged += 1;
      if (result === "hit") hits += 1;
    }
    const reachedOn = request.reachedOn[measure];
    if (reachedOn) {
      reached += 1;
      totalDays += Math.max(
        0,
        Math.round((dayNumber(reachedOn) - utcDay(request.requestedAt)) / MS_PER_DAY),
      );
    }
  }
  return {
    hits,
    judged,
    rate: judged ? Math.round((hits / judged) * 100) : null,
    averageDays: reached ? Math.round((totalDays / reached) * 10) / 10 : null,
    reached,
  };
}

export interface GroupSummaryRow {
  id: string;
  name: string;
  requests: number;
  members: number;
  needsAttention: number;
  measures: Record<InTimeMeasure, InTimeSummary>;
  /** Too few requests in the period to compare fairly. */
  small: boolean;
}

/**
 * Aggregates per-group counts and in-time measures in a single O(G + R) pass
 * over groups and requests.
 */
export function aggregateGroupRows(
  groups: readonly InsightsGroup[],
  requests: readonly InsightsRequest[],
  filters: Pick<InsightsFilters, "who">,
  range: DateRange,
): GroupSummaryRow[] {
  const stageRange = fromStageDates(range);
  const rangeStartMs = range.start ? range.start.getTime() : null;
  const rangeEndMs = range.end.getTime();
  const stageStartMs = stageRange.start ? stageRange.start.getTime() : null;

  const byGroup = new Map<
    string,
    {
      requests: number;
      members: number;
      needsAttention: number;
      measures: InTimeAccumulator;
    }
  >();

  for (let i = 0; i < groups.length; i++) {
    const id = groups[i].id;
    if (!byGroup.has(id)) {
      byGroup.set(id, {
        requests: 0,
        members: 0,
        needsAttention: 0,
        measures: createInTimeAccumulator(),
      });
    }
  }

  for (let i = 0; i < requests.length; i++) {
    const request = requests[i];
    if (!matchesAudience(request.isNewcomer, filters)) continue;
    const entry = byGroup.get(request.groupId);
    if (!entry) continue;

    if (request.status === "active") entry.members += 1;
    if (request.followUp === "needs_attention") entry.needsAttention += 1;

    if (!request.requestedAt) continue;
    const requestedMs = new Date(request.requestedAt).getTime();
    if (
      (rangeStartMs === null || requestedMs >= rangeStartMs) &&
      requestedMs <= rangeEndMs
    ) {
      entry.requests += 1;
      if (stageStartMs === null || requestedMs >= stageStartMs) {
        accumulateInTime(entry.measures, request, requestedMs);
      }
    }
  }

  return groups.map((group) => {
    const entry = byGroup.get(group.id)!;
    return {
      id: group.id,
      name: group.name,
      requests: entry.requests,
      members: entry.members,
      needsAttention: entry.needsAttention,
      measures: finalizeInTimeAccumulator(entry.measures),
      small: entry.requests < SMALL_GROUP_REQUESTS,
    };
  });
}

export interface TeamBucketRow {
  key: string;
  label: string;
  inProgress: boolean;
  requests: number;
  measures: Record<InTimeMeasure, InTimeSummary>;
  reachedOut: number | null;
  spokenTo: number | null;
  attended: number | null;
}

/**
 * Buckets requests into period rows in O(R log B + B) time using binary search,
 * parsing each request's requestedAt timestamp once.
 */
export function buildTeamBucketRows(
  requests: readonly InsightsRequest[],
  counted: DateRange,
  period: Period,
  now: Date,
): TeamBucketRow[] {
  const start = counted.start ?? STAGE_DATES_FROM;
  const buckets =
    counted.end >= start ? periodBuckets(start, counted.end, period, now) : [];
  if (buckets.length === 0) return [];

  const bounds = extractBucketBounds(buckets);
  const counts = new Array<number>(buckets.length).fill(0);
  const accumulators = buckets.map(() => createInTimeAccumulator());

  for (let i = 0; i < requests.length; i++) {
    const request = requests[i];
    const requestedMs = new Date(request.requestedAt).getTime();
    const index = findBucketIndex(bounds, requestedMs);
    if (index < 0) continue;
    counts[index] += 1;
    accumulateInTime(accumulators[index], request, requestedMs);
  }

  return buckets.map((bucket, index) => {
    const measures = finalizeInTimeAccumulator(accumulators[index]);
    return {
      key: bucket.key,
      label: bucket.label,
      inProgress: bucket.inProgress,
      requests: counts[index],
      measures,
      reachedOut: measures.reachedOut.rate,
      spokenTo: measures.spokenTo.rate,
      attended: measures.attended.rate,
    };
  });
}

/** Requests made in the range by the people the filter includes. */
export function requestsIn(
  requests: InsightsRequest[],
  filters: Pick<InsightsFilters, "who">,
  range: DateRange,
) {
  return requests.filter(
    (request) =>
      matchesAudience(request.isNewcomer, filters) &&
      inRange(request.requestedAt, range),
  );
}

/** Whole days between two timestamps, by calendar day. */
export function daysBetween(from: string, to: string) {
  return Math.max(0, Math.round((utcDay(to) - utcDay(from)) / MS_PER_DAY));
}

export function percent(part: number, whole: number) {
  return whole ? Math.round((part / whole) * 100) : 0;
}

/** "1 request", "2 requests". */
export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The "Whole church" row of the Groups scorecard. Its counts add up the group
 * rows, so the columns total. Its measures are the church's own figures,
 * worked out exactly as on the Team tab, so the two tabs always agree.
 */
export function wholeChurchRow(
  rows: readonly GroupSummaryRow[],
  requests: InsightsRequest[],
  filters: Pick<InsightsFilters, "who">,
  range: DateRange,
): Omit<GroupSummaryRow, "id" | "name" | "small"> {
  let requestCount = 0;
  let members = 0;
  let needsAttention = 0;
  for (const row of rows) {
    requestCount += row.requests;
    members += row.members;
    needsAttention += row.needsAttention;
  }
  return {
    requests: requestCount,
    members,
    needsAttention,
    measures: summariseAllInTime(requestsIn(requests, filters, fromStageDates(range))),
  };
}

/**
 * A group's measure is worth a look when it's below the church's. Groups with
 * too few requests to compare never are: one miss can swing them a long way.
 */
export function isBelowChurch(
  row: Pick<GroupSummaryRow, "measures" | "small">,
  church: Pick<GroupSummaryRow, "measures">,
  measure: InTimeMeasure,
): boolean {
  const group = row.measures[measure].rate;
  const whole = church.measures[measure].rate;
  return !row.small && group !== null && whole !== null && group < whole;
}
