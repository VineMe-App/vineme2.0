import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { describe, it } from "vitest";
import {
  periodBuckets,
  type DateRange,
  type InsightsFilters,
  type Period,
} from "@/lib/dashboard/insights-filters";
import {
  aggregateGroupRows,
  buildTeamBucketRows,
  countByPeriod,
  fromStageDates,
  inTimeMeasureKeys,
  isBelowChurch,
  matchesAudience,
  requestsIn,
  SMALL_GROUP_REQUESTS,
  STAGE_DATES_FROM,
  summariseAllInTime,
  summariseInTime,
  wholeChurchRow,
  type GroupSummaryRow,
  type InTimeSummary,
  type PeriodRow,
  type TeamBucketRow,
} from "@/lib/dashboard/insights-measures";
import type {
  FollowUpState,
  InTimeMeasure,
  InTimeResult,
  InsightsGroup,
  InsightsRequest,
} from "@/lib/dashboard/types";

// ---------------------------------------------------------------------------
// Baseline reference implementations (pre-optimization) for equivalence tests
// ---------------------------------------------------------------------------

function baselineCountByPeriod<T, K extends string>(
  items: T[],
  dateOf: (item: T) => string,
  seriesOf: (item: T) => K | null,
  seriesKeys: readonly K[],
  range: DateRange,
  period: Period,
  now: Date,
): PeriodRow<K>[] {
  const earliest = items.reduce<Date | null>((first, item) => {
    const date = new Date(dateOf(item));
    return !first || date < first ? date : first;
  }, null);
  const start = range.start ?? earliest;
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

  for (const item of items) {
    const time = new Date(dateOf(item)).getTime();
    const index = buckets.findIndex(
      (bucket) => time >= bucket.start.getTime() && time < bucket.end.getTime(),
    );
    const series = seriesOf(item);
    if (index < 0 || !series) continue;
    const row = rows[index] as Record<string, number>;
    row[series] += 1;
    row.total += 1;
  }
  return rows;
}

function baselineAggregateGroupRows(
  groups: readonly InsightsGroup[],
  requests: InsightsRequest[],
  filters: Pick<InsightsFilters, "who">,
  range: DateRange,
): GroupSummaryRow[] {
  const inRangeReqs = requestsIn(requests, filters, range);
  const counted = requestsIn(requests, filters, fromStageDates(range));
  const audience = requests.filter((request) =>
    matchesAudience(request.isNewcomer, filters),
  );

  return groups.map((group) => {
    const reqCount = inRangeReqs.filter(
      (request) => request.groupId === group.id,
    ).length;
    const measured = counted.filter((request) => request.groupId === group.id);
    const mine = audience.filter((request) => request.groupId === group.id);
    return {
      id: group.id,
      name: group.name,
      requests: reqCount,
      members: mine.filter((request) => request.status === "active").length,
      needsAttention: mine.filter(
        (request) => request.followUp === "needs_attention",
      ).length,
      measures: Object.fromEntries(
        inTimeMeasureKeys.map((key) => [key, summariseInTime(measured, key)]),
      ) as Record<InTimeMeasure, InTimeSummary>,
      small: reqCount < SMALL_GROUP_REQUESTS,
    };
  });
}

function baselineBuildTeamBucketRows(
  requests: InsightsRequest[],
  counted: DateRange,
  period: Period,
  now: Date,
): TeamBucketRow[] {
  const buckets =
    counted.end >= (counted.start ?? STAGE_DATES_FROM)
      ? periodBuckets(counted.start ?? STAGE_DATES_FROM, counted.end, period, now)
      : [];
  return buckets.map((bucket) => {
    const inBucket = requests.filter((request) => {
      const time = new Date(request.requestedAt).getTime();
      return time >= bucket.start.getTime() && time < bucket.end.getTime();
    });
    const measures = Object.fromEntries(
      inTimeMeasureKeys.map((key) => [key, summariseInTime(inBucket, key)]),
    ) as Record<InTimeMeasure, InTimeSummary>;
    return {
      key: bucket.key,
      label: bucket.label,
      inProgress: bucket.inProgress,
      requests: inBucket.length,
      measures,
      reachedOut: measures.reachedOut.rate,
      spokenTo: measures.spokenTo.rate,
      attended: measures.attended.rate,
    };
  });
}

// ---------------------------------------------------------------------------
// Deterministic synthetic dataset generator
// ---------------------------------------------------------------------------

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function addDaysIso(baseMs: number, offsetDays: number): string {
  const d = new Date(baseMs + offsetDays * 864e5);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function buildSyntheticDataset(
  groupCount: number,
  requestCount: number,
  spanWeeks: number,
) {
  const rand = createRng(42);
  const groups: InsightsGroup[] = Array.from({ length: groupCount }, (_, i) => ({
    id: `group-${String(i + 1).padStart(3, "0")}`,
    name: `Group ${String(i + 1).padStart(3, "0")}`,
    atCapacity: i % 10 === 0,
  }));

  // End date: 2027-12-27 so 104 weekly buckets stay after STAGE_DATES_FROM (2026-01-01)
  const endDate = new Date(2027, 11, 27, 23, 59, 59, 999);
  const startDate = new Date(
    endDate.getTime() - (spanWeeks - 1) * 7 * 864e5,
  );
  const startMs = startDate.getTime();
  const spanMs = endDate.getTime() - startMs;

  const statuses = ["pending", "active", "inactive", "archived"] as const;
  const followUps: (FollowUpState | null)[] = [
    "needs_first_contact",
    "on_track",
    "needs_attention",
    null,
  ];
  const results: InTimeResult[] = ["hit", "miss", null];

  const requests: InsightsRequest[] = Array.from({ length: requestCount }, (_, i) => {
    // Include a small slice before STAGE_DATES_FROM and for an unknown groupId
    const isPreStage = i % 50 === 0;
    const reqMs = isPreStage
      ? Date.UTC(2025, 6, 15, 10, 0, 0)
      : startMs + Math.floor(rand() * spanMs);
    const requestedAt = new Date(reqMs).toISOString();
    const status = statuses[Math.floor(rand() * statuses.length)];
    const followUp =
      status === "pending"
        ? followUps[Math.floor(rand() * 3)]
        : null;
    const groupId =
      i % 97 === 0
        ? "closed-group"
        : groups[Math.floor(rand() * groupCount)].id;

    const r1 = results[Math.floor(rand() * results.length)];
    const r2 = results[Math.floor(rand() * results.length)];
    const r3 = results[Math.floor(rand() * results.length)];

    return {
      groupId,
      isNewcomer: rand() < 0.35,
      status,
      requestedAt,
      archivedAt:
        status === "archived"
          ? new Date(reqMs + Math.floor(rand() * 20) * 864e5).toISOString()
          : null,
      archiveReason: status === "archived" ? "No longer interested" : null,
      followUp,
      reachedOn: {
        reachedOut: r1 ? addDaysIso(reqMs, Math.floor(rand() * 10)) : null,
        spokenTo: r2 ? addDaysIso(reqMs, Math.floor(rand() * 20)) : null,
        attended: r3 ? addDaysIso(reqMs, Math.floor(rand() * 35)) : null,
      },
      inTime: {
        reachedOut: r1,
        spokenTo: r2,
        attended: r3,
      },
    };
  });

  return { groups, requests, startDate, endDate };
}

// ---------------------------------------------------------------------------
// Unit tests
// ---------------------------------------------------------------------------

describe("insights-measures equivalence and edge cases", () => {
  it("countByPeriod matches baseline across empty, open-ended, custom, in-progress, and boundary cases", () => {
    const now = new Date(2026, 5, 18, 12, 0, 0); // 18 Jun 2026 (in progress week/month/quarter)
    const keys = ["active", "pending", "archived"] as const;

    // Empty dataset with open-ended start
    assert.deepEqual(
      countByPeriod(
        [],
        (x: { d: string }) => x.d,
        () => "active",
        keys,
        { start: null, end: now },
        "week",
        now,
      ),
      [],
    );

    // Empty dataset with explicit start
    const fixedRange: DateRange = {
      start: new Date(2026, 3, 1),
      end: new Date(2026, 5, 30, 23, 59, 59, 999),
    };
    assert.deepEqual(
      countByPeriod(
        [],
        (x: { d: string }) => x.d,
        () => "active",
        keys,
        fixedRange,
        "month",
        now,
      ),
      baselineCountByPeriod(
        [],
        (x: { d: string }) => x.d,
        () => "active",
        keys,
        fixedRange,
        "month",
        now,
      ),
    );

    const items = [
      { d: new Date(2026, 3, 1, 0, 0, 0).toISOString(), s: "active" as const }, // exact bucket start
      { d: new Date(2026, 4, 1, 0, 0, 0).toISOString(), s: "pending" as const }, // exact next bucket start
      { d: new Date(2026, 5, 18, 9, 30, 0).toISOString(), s: "archived" as const }, // in-progress bucket
      { d: new Date(2026, 5, 18, 15, 0, 0).toISOString(), s: null }, // null series
      { d: new Date(2025, 0, 1, 0, 0, 0).toISOString(), s: "active" as const }, // out of fixedRange
    ];

    for (const period of ["week", "month", "quarter"] as const) {
      for (const range of [fixedRange, { start: null, end: now }]) {
        const actual = countByPeriod(
          items,
          (i) => i.d,
          (i) => i.s,
          keys,
          range,
          period,
          now,
        );
        const expected = baselineCountByPeriod(
          items,
          (i) => i.d,
          (i) => i.s,
          keys,
          range,
          period,
          now,
        );
        assert.deepEqual(actual, expected);
      }
    }
  });

  it("summariseAllInTime matches summariseInTime for every measure including timezone offsets and clamping", () => {
    const requests: InsightsRequest[] = [
      {
        groupId: "g1",
        isNewcomer: true,
        status: "active",
        requestedAt: "2026-03-15T23:30:00-05:00", // UTC date is 2026-03-16
        archivedAt: null,
        archiveReason: null,
        followUp: null,
        reachedOn: {
          reachedOut: "2026-03-16", // 0 days
          spokenTo: "2026-03-15", // before UTC day -> clamped to 0
          attended: "2026-03-26", // 10 days
        },
        inTime: {
          reachedOut: "hit",
          spokenTo: "hit",
          attended: "miss",
        },
      },
      {
        groupId: "g1",
        isNewcomer: false,
        status: "pending",
        requestedAt: "2026-04-01T08:00:00Z",
        archivedAt: null,
        archiveReason: null,
        followUp: "on_track",
        reachedOn: {
          reachedOut: "2026-04-04",
          spokenTo: null,
          attended: null,
        },
        inTime: {
          reachedOut: "hit",
          spokenTo: null,
          attended: null,
        },
      },
      {
        groupId: "g1",
        isNewcomer: false,
        status: "archived",
        requestedAt: "2026-04-02T12:00:00Z",
        archivedAt: "2026-04-05T12:00:00Z",
        archiveReason: "Withdrew",
        followUp: null,
        reachedOn: {
          reachedOut: null,
          spokenTo: null,
          attended: null,
        },
        inTime: {
          reachedOut: "miss",
          spokenTo: "miss",
          attended: "miss",
        },
      },
    ];

    const all = summariseAllInTime(requests);
    for (const measure of inTimeMeasureKeys) {
      assert.deepEqual(all[measure], summariseInTime(requests, measure));
    }

    // Empty input
    const empty = summariseAllInTime([]);
    for (const measure of inTimeMeasureKeys) {
      assert.deepEqual(empty[measure], {
        hits: 0,
        judged: 0,
        rate: null,
        averageDays: null,
        reached: 0,
      });
    }
  });

  it("aggregateGroupRows matches baseline across small groups, pre-STAGE_DATES_FROM, newcomers, and custom ranges", () => {
    const { groups, requests, startDate, endDate } = buildSyntheticDataset(20, 400, 30);

    const ranges: DateRange[] = [
      { start: null, end: endDate },
      { start: startDate, end: endDate },
      { start: new Date(2025, 0, 1), end: new Date(2025, 11, 31, 23, 59, 59, 999) }, // entirely before STAGE_DATES_FROM
      { start: new Date(2025, 5, 1), end: endDate }, // straddles STAGE_DATES_FROM
    ];

    for (const who of ["everyone", "newcomers"] as const) {
      for (const range of ranges) {
        const actual = aggregateGroupRows(groups, requests, { who }, range);
        const expected = baselineAggregateGroupRows(groups, requests, { who }, range);
        assert.deepEqual(actual, expected);
      }
    }

    // Empty groups / requests
    assert.deepEqual(
      aggregateGroupRows([], requests, { who: "everyone" }, { start: null, end: endDate }),
      [],
    );
    const zeroRows = aggregateGroupRows(
      groups.slice(0, 2),
      [],
      { who: "everyone" },
      { start: startDate, end: endDate },
    );
    assert.equal(zeroRows.length, 2);
    assert.equal(zeroRows[0].small, true);
    assert.equal(zeroRows[0].requests, 0);
  });

  it("isBelowChurch() flags only measures below the church, never small groups", () => {
    const emptySummary: InTimeSummary = {
      hits: 0,
      judged: 0,
      rate: null,
      averageDays: null,
      reached: 0,
    };
    const makeRow = (
      id: string,
      requests: number,
      rate: number | null,
    ): GroupSummaryRow => ({
      id,
      name: id,
      requests,
      members: requests,
      needsAttention: 0,
      small: requests < SMALL_GROUP_REQUESTS,
      measures: {
        reachedOut: rate === null ? emptySummary : { hits: 1, judged: 1, rate, averageDays: 2, reached: 1 },
        spokenTo: emptySummary,
        attended: emptySummary,
      },
    });
    const church = makeRow("church", 40, 61);

    assert.equal(isBelowChurch(makeRow("below", 10, 48), church, "reachedOut"), true);
    assert.equal(isBelowChurch(makeRow("level", 10, 61), church, "reachedOut"), false);
    assert.equal(isBelowChurch(makeRow("above", 10, 80), church, "reachedOut"), false);
    // Too few requests to compare: never flagged, however low.
    assert.equal(isBelowChurch(makeRow("small", 3, 0), church, "reachedOut"), false);
    // Nothing known yet, for the group or the church.
    assert.equal(isBelowChurch(makeRow("unknown", 10, null), church, "reachedOut"), false);
    assert.equal(isBelowChurch(makeRow("below", 10, 48), church, "spokenTo"), false);
  });

  it("wholeChurchRow() adds up the groups and matches the Team tab's measures", () => {
    const { groups, requests, startDate, endDate } = buildSyntheticDataset(12, 400, 20);
    const range: DateRange = { start: startDate, end: endDate };
    const rows = aggregateGroupRows(groups, requests, { who: "everyone" }, range);
    const church = wholeChurchRow(rows, requests, { who: "everyone" }, range);

    const sum = (key: "requests" | "members" | "needsAttention") =>
      rows.reduce((total, row) => total + row[key], 0);
    assert.equal(church.requests, sum("requests"));
    assert.equal(church.members, sum("members"));
    assert.equal(church.needsAttention, sum("needsAttention"));

    // The Team tab works its figures out like this.
    const team = summariseAllInTime(
      requestsIn(requests, { who: "everyone" }, fromStageDates(range)),
    );
    assert.deepEqual(church.measures, team);
  });

  it("buildTeamBucketRows matches baseline across weekly/monthly/quarterly, in-progress, and pre-STAGE_DATES_FROM ranges", () => {
    const { requests, startDate, endDate } = buildSyntheticDataset(15, 500, 26);
    const now = new Date(endDate.getTime() - 2 * 864e5); // puts last bucket in progress

    const ranges: DateRange[] = [
      fromStageDates({ start: startDate, end: endDate }),
      fromStageDates({ start: null, end: endDate }),
      fromStageDates({ start: new Date(2025, 0, 1), end: new Date(2025, 11, 31) }), // end < STAGE_DATES_FROM
    ];

    for (const period of ["week", "month", "quarter"] as const) {
      for (const counted of ranges) {
        const filtered = requestsIn(requests, { who: "everyone" }, counted);
        const actual = buildTeamBucketRows(filtered, counted, period, now);
        const expected = baselineBuildTeamBucketRows(filtered, counted, period, now);
        assert.deepEqual(actual, expected);
      }
    }
  });
});

describe("insights-measures synthetic benchmark (100 groups, 5,000 requests, 104 weekly buckets)", () => {
  it("demonstrates substantial speedup on GroupsTab aggregation, TeamTab bucketing, and countByPeriod", () => {
    const { groups, requests, startDate, endDate } = buildSyntheticDataset(
      100,
      5000,
      104,
    );
    const range: DateRange = { start: startDate, end: endDate };
    const counted = fromStageDates(range);
    const now = endDate;
    const countedRequests = requestsIn(requests, { who: "everyone" }, counted);
    const requestKeys = ["active", "inactive", "pending", "archived"] as const;

    // Verify exact equivalence on the full 100-group / 5,000-request dataset first
    assert.deepEqual(
      aggregateGroupRows(groups, requests, { who: "everyone" }, range),
      baselineAggregateGroupRows(groups, requests, { who: "everyone" }, range),
    );
    assert.deepEqual(
      buildTeamBucketRows(countedRequests, counted, "week", now),
      baselineBuildTeamBucketRows(countedRequests, counted, "week", now),
    );
    assert.deepEqual(
      countByPeriod(
        requests,
        (r) => r.requestedAt,
        (r) =>
          requestKeys.includes(r.status as (typeof requestKeys)[number])
            ? (r.status as (typeof requestKeys)[number])
            : null,
        requestKeys,
        range,
        "week",
        now,
      ),
      baselineCountByPeriod(
        requests,
        (r) => r.requestedAt,
        (r) =>
          requestKeys.includes(r.status as (typeof requestKeys)[number])
            ? (r.status as (typeof requestKeys)[number])
            : null,
        requestKeys,
        range,
        "week",
        now,
      ),
    );

    const measure = (fn: () => unknown, runs = 5) => {
      // Warmup
      fn();
      const t0 = performance.now();
      for (let i = 0; i < runs; i++) fn();
      return (performance.now() - t0) / runs;
    };

    const groupsBaselineMs = measure(() =>
      baselineAggregateGroupRows(groups, requests, { who: "everyone" }, range),
    );
    const groupsOptMs = measure(() =>
      aggregateGroupRows(groups, requests, { who: "everyone" }, range),
    );

    const teamBaselineMs = measure(() =>
      baselineBuildTeamBucketRows(countedRequests, counted, "week", now),
    );
    const teamOptMs = measure(() =>
      buildTeamBucketRows(countedRequests, counted, "week", now),
    );

    const periodBaselineMs = measure(() =>
      baselineCountByPeriod(
        requests,
        (r) => r.requestedAt,
        (r) =>
          requestKeys.includes(r.status as (typeof requestKeys)[number])
            ? (r.status as (typeof requestKeys)[number])
            : null,
        requestKeys,
        range,
        "week",
        now,
      ),
    );
    const periodOptMs = measure(() =>
      countByPeriod(
        requests,
        (r) => r.requestedAt,
        (r) =>
          requestKeys.includes(r.status as (typeof requestKeys)[number])
            ? (r.status as (typeof requestKeys)[number])
            : null,
        requestKeys,
        range,
        "week",
        now,
      ),
    );

    console.log(
      [
        "Benchmark (100 groups, 5,000 requests, 104 weekly buckets):",
        `  GroupsTab aggregation : ${groupsBaselineMs.toFixed(2)}ms -> ${groupsOptMs.toFixed(2)}ms (${(groupsBaselineMs / groupsOptMs).toFixed(1)}x faster)`,
        `  TeamTab bucketing     : ${teamBaselineMs.toFixed(2)}ms -> ${teamOptMs.toFixed(2)}ms (${(teamBaselineMs / teamOptMs).toFixed(1)}x faster)`,
        `  countByPeriod         : ${periodBaselineMs.toFixed(2)}ms -> ${periodOptMs.toFixed(2)}ms (${(periodBaselineMs / periodOptMs).toFixed(1)}x faster)`,
      ].join("\n"),
    );

    assert.ok(
      groupsOptMs < groupsBaselineMs,
      `Expected GroupsTab aggregation speedup (${groupsOptMs}ms < ${groupsBaselineMs}ms)`,
    );
    assert.ok(
      teamOptMs < teamBaselineMs,
      `Expected TeamTab bucketing speedup (${teamOptMs}ms < ${teamBaselineMs}ms)`,
    );
    assert.ok(
      periodOptMs < periodBaselineMs,
      `Expected countByPeriod speedup (${periodOptMs}ms < ${periodBaselineMs}ms)`,
    );
  });
});
