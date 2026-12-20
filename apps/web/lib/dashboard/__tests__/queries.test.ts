import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import type { AdminContextValue } from "@/lib/dashboard/admin-context";
import {
  fetchAllRows,
  fetchFollowUps,
  fetchGroups,
  fetchInsights,
  fetchMembers,
} from "@/lib/dashboard/queries";

// ---------------------------------------------------------------------------
// Mock Supabase client helper
// ---------------------------------------------------------------------------

type QueryCall = {
  table: string;
  columns: string;
  options?: { count?: string; head?: boolean };
  filters: Array<{ op: string; col: string; val: unknown }>;
  range?: [number, number];
};

type MockTableHandler = (
  call: QueryCall,
) => Promise<{ data: unknown[] | null; error: unknown; count: number | null }>;

function createMockSupabase(handler: MockTableHandler) {
  const calls: QueryCall[] = [];
  let inFlight = 0;
  let maxInFlight = 0;

  const supabase = {
    from(table: string) {
      const state: QueryCall = {
        table,
        columns: "",
        filters: [],
      };

      const builder = {
        select(columns: string, options?: { count?: string; head?: boolean }) {
          state.columns = columns;
          state.options = options;
          return builder;
        },
        eq(col: string, val: unknown) {
          state.filters.push({ op: "eq", col, val });
          return builder;
        },
        in(col: string, val: unknown) {
          state.filters.push({ op: "in", col, val });
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        range(from: number, to: number) {
          state.range = [from, to];
          return builder;
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?:
            | ((value: {
                data: unknown[] | null;
                error: unknown;
                count: number | null;
              }) => TResult1 | PromiseLike<TResult1>)
            | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          const snapshot: QueryCall = {
            ...state,
            filters: [...state.filters],
            range: state.range ? [...state.range] : undefined,
          };
          calls.push(snapshot);
          const promise = (async () => {
            inFlight += 1;
            if (inFlight > maxInFlight) maxInFlight = inFlight;
            try {
              return await handler(snapshot);
            } finally {
              inFlight -= 1;
            }
          })();
          return promise.then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };

  return {
    admin: {
      supabase: supabase as unknown as AdminContextValue["supabase"],
      churchId: "church-1",
      serviceId: "service-1",
    } as AdminContextValue,
    calls,
    getMaxInFlight: () => maxInFlight,
  };
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// fetchAllRows unit tests
// ---------------------------------------------------------------------------

describe("fetchAllRows", () => {
  it("returns empty array when first page has no rows", async () => {
    const calls: Array<{ from: number; to: number; includeCount: boolean }> = [];
    const rows = await fetchAllRows<{ id: number }>(async (from, to, includeCount) => {
      calls.push({ from, to, includeCount });
      return { data: [], error: null, count: 0 };
    });

    expect(rows).toEqual([]);
    expect(calls).toEqual([{ from: 0, to: 999, includeCount: true }]);
  });

  it("stops after a single batch when total fits in BATCH (1000)", async () => {
    const dataset = Array.from({ length: 1000 }, (_, i) => ({ id: i }));
    const calls: Array<{ from: number; to: number; includeCount: boolean }> = [];

    const rows = await fetchAllRows<{ id: number }>(async (from, to, includeCount) => {
      calls.push({ from, to, includeCount });
      return {
        data: dataset.slice(from, to + 1),
        error: null,
        count: includeCount ? dataset.length : null,
      };
    });

    expect(rows).toEqual(dataset);
    expect(calls).toEqual([{ from: 0, to: 999, includeCount: true }]);
  });

  it("fetches remaining 1,000-row pages in bounded parallel (max 4), requests count only on page 1, and preserves order", async () => {
    const dataset = Array.from({ length: 6500 }, (_, i) => ({ id: i }));
    const calls: Array<{ from: number; to: number; includeCount: boolean }> = [];
    let inFlight = 0;
    let maxInFlight = 0;

    const rows = await fetchAllRows<{ id: number }>(async (from, to, includeCount) => {
      calls.push({ from, to, includeCount });
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        // Invert latency so later pages resolve before earlier ones to verify reassembly order.
        const pageIndex = Math.floor(from / 1000);
        await delay(Math.max(1, (8 - pageIndex) * 4));
        return {
          data: dataset.slice(from, to + 1),
          error: null,
          count: includeCount ? dataset.length : null,
        };
      } finally {
        inFlight -= 1;
      }
    });

    expect(rows).toEqual(dataset);
    expect(calls).toHaveLength(7);
    expect(calls.filter((c) => c.includeCount)).toHaveLength(1);
    expect(calls[0]).toEqual({ from: 0, to: 999, includeCount: true });
    expect(calls.slice(1).every((c) => c.includeCount === false)).toBe(true);
    expect(maxInFlight).toBe(4);
  });

  it("adapts stride to firstPage.length when PostgREST max_rows cap is below 1000", async () => {
    const MAX_ROWS_CAP = 250;
    const dataset = Array.from({ length: 1120 }, (_, i) => ({ id: i }));
    const ranges: Array<[number, number, boolean]> = [];
    let inFlight = 0;
    let maxInFlight = 0;

    const rows = await fetchAllRows<{ id: number }>(async (from, to, includeCount) => {
      ranges.push([from, to, includeCount]);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await delay(2);
        const cappedEnd = Math.min(to + 1, from + MAX_ROWS_CAP);
        return {
          data: dataset.slice(from, cappedEnd),
          error: null,
          count: includeCount ? dataset.length : null,
        };
      } finally {
        inFlight -= 1;
      }
    });

    expect(rows).toEqual(dataset);
    expect(ranges).toEqual([
      [0, 999, true],
      [250, 499, false],
      [500, 749, false],
      [750, 999, false],
      [1000, 1249, false],
    ]);
    expect(maxInFlight).toBeLessThanOrEqual(4);
  });

  it("falls back to sequential fetching when first-page count is null", async () => {
    const dataset = Array.from({ length: 2350 }, (_, i) => ({ id: i }));
    const calls: Array<{ from: number; to: number; includeCount: boolean }> = [];
    let inFlight = 0;
    let maxInFlight = 0;

    const rows = await fetchAllRows<{ id: number }>(async (from, to, includeCount) => {
      calls.push({ from, to, includeCount });
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await delay(2);
        return {
          data: dataset.slice(from, to + 1),
          error: null,
          count: null,
        };
      } finally {
        inFlight -= 1;
      }
    });

    expect(rows).toEqual(dataset);
    expect(maxInFlight).toBe(1);
    expect(calls).toEqual([
      { from: 0, to: 999, includeCount: true },
      { from: 1000, to: 1999, includeCount: false },
      { from: 2000, to: 2999, includeCount: false },
    ]);
  });

  it("propagates errors from the first page or any parallel page", async () => {
    await expect(
      fetchAllRows(async () => ({
        data: null,
        error: new Error("first-page-failure"),
        count: null,
      })),
    ).rejects.toThrow("first-page-failure");

    await expect(
      fetchAllRows(async (from, to, includeCount) => {
        if (from === 0) {
          return {
            data: Array.from({ length: 1000 }, (_, i) => ({ id: i })),
            error: null,
            count: includeCount ? 3000 : null,
          };
        }
        if (from === 2000) {
          return { data: null, error: new Error("third-page-failure"), count: null };
        }
        return {
          data: Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i })),
          error: null,
          count: null,
        };
      }),
    ).rejects.toThrow("third-page-failure");
  });
});

// ---------------------------------------------------------------------------
// Dashboard loader integration tests (count option & merged Insights scan)
// ---------------------------------------------------------------------------

describe("dashboard query loaders", () => {
  it("requests exact count only on first batch across fetchMembers, fetchGroups, and fetchFollowUps", async () => {
    const peopleCount = 1250;
    const requestCount = 1150;
    const noteCount = 1050;

    const peopleDataset = Array.from({ length: peopleCount }, (_, i) => ({
      person_id: `p-${String(i).padStart(4, "0")}`,
      person_name: `Person ${i}`,
      person_avatar_url: null,
      signed_up_at: "2026-03-01T10:00:00Z",
      is_new: false,
      newcomer: i % 3 === 0,
      is_admin: false,
      is_leader: false,
      outcome: "connected",
      needs_help: false,
    }));

    const userDetailsDataset = Array.from({ length: peopleCount }, (_, i) => ({
      id: `p-${String(i).padStart(4, "0")}`,
      bio: `Bio ${i}`,
      group_memberships: [],
    }));

    const requestsDataset = Array.from({ length: requestCount }, (_, i) => ({
      request_id: `r-${String(i).padStart(4, "0")}`,
      person_id: `p-${String(i).padStart(4, "0")}`,
      person_name: `Person ${i}`,
      person_avatar_url: null,
      group_id: "g-1",
      group_title: "Alpha Group",
      leaders: [{ id: "l-1", name: "Leader One", avatar_url: null }],
      role: "member",
      status: "pending",
      stage: 1,
      requested_at: "2026-03-01T10:00:00Z",
      reached_out_at: "2026-03-02T10:00:00Z",
      spoken_to_at: null,
      attended_at: null,
      last_action_at: "2026-03-02T10:00:00Z",
      limit_days: 10,
      days_until_due: 4,
      follow_up: "on_track",
    }));

    const notesDataset = Array.from({ length: noteCount }, (_, i) => ({
      membership_id: `r-${String(i).padStart(4, "0")}`,
      note_type: "manual",
      note_text: `Note ${i}`,
      new_journey_status: null,
      created_at: "2026-03-03T10:00:00Z",
    }));

    const groupsDataset = [
      {
        id: "g-1",
        title: "Alpha Group",
        description: "Desc",
        image_url: null,
        whatsapp_link: null,
        meeting_day: "Tuesday",
        meeting_time: "19:30:00",
        at_capacity: false,
        status: "approved",
        location: { name: "Central" },
        group_memberships: [],
      },
    ];

    const { admin, calls } = createMockSupabase(async (call) => {
      const [from, to] = call.range ?? [0, 99999];
      const sliceOf = <T,>(arr: T[]) => ({
        data: arr.slice(from, to + 1),
        error: null,
        count: call.options?.count === "exact" ? arr.length : null,
      });

      switch (call.table) {
        case "dashboard_people":
          return sliceOf(peopleDataset);
        case "users":
          return sliceOf(userDetailsDataset);
        case "dashboard_requests":
          return sliceOf(requestsDataset);
        case "group_membership_notes":
          return sliceOf(notesDataset);
        case "groups":
          return { data: groupsDataset, error: null, count: null };
        default:
          throw new Error(`Unexpected table ${call.table}`);
      }
    });

    const members = await fetchMembers(admin);
    expect(members).toHaveLength(peopleCount);

    const groups = await fetchGroups(admin);
    expect(groups).toHaveLength(1);
    expect(groups[0].pendingFollowUps).toBe(requestCount);

    const followUps = await fetchFollowUps(admin);
    expect(followUps).toHaveLength(requestCount);
    expect(followUps[0].notes).toEqual(["Note 0"]);

    // Every paginated call (has range) must only set count: "exact" when from === 0
    const paginatedCalls = calls.filter((c) => c.range !== undefined);
    expect(paginatedCalls.length).toBeGreaterThan(5);
    for (const call of paginatedCalls) {
      const [from] = call.range!;
      if (from === 0) {
        expect(call.options).toEqual({ count: "exact" });
      } else {
        expect(call.options).toBeUndefined();
      }
    }
  });

  it("fetchInsights scans dashboard_requests once with all 14 columns when in-time columns exist", async () => {
    const peopleRows = Array.from({ length: 1200 }, (_, i) => ({
      person_id: `p-${String(i).padStart(4, "0")}`,
      signed_up_at: "2026-03-01T10:00:00Z",
      newcomer: i % 2 === 0,
      outcome: "connected",
      furthest_stage: 3,
      plugged_in: true,
    }));

    const requestRows = Array.from({ length: 2400 }, (_, i) => ({
      request_id: `r-${String(i).padStart(4, "0")}`,
      group_id: "g-1",
      newcomer: i % 2 === 0,
      status: "active",
      requested_at: "2026-03-01T10:00:00Z",
      archived_at: null,
      archive_reason: null,
      follow_up: null,
      reached_out_on: "2026-03-02",
      spoken_to_on: "2026-03-04",
      attended_on: "2026-03-10",
      reached_out_in_time: "hit",
      spoken_to_in_time: "hit",
      attended_in_time: "miss",
    }));

    const { admin, calls } = createMockSupabase(async (call) => {
      const [from, to] = call.range ?? [0, 99999];
      if (call.table === "dashboard_people") {
        return {
          data: peopleRows.slice(from, to + 1),
          error: null,
          count: call.options?.count === "exact" ? peopleRows.length : null,
        };
      }
      if (call.table === "dashboard_requests") {
        return {
          data: requestRows.slice(from, to + 1),
          error: null,
          count: call.options?.count === "exact" ? requestRows.length : null,
        };
      }
      if (call.table === "groups") {
        return {
          data: [{ id: "g-1", title: "Alpha", at_capacity: false }],
          error: null,
          count: null,
        };
      }
      throw new Error(`Unexpected table ${call.table}`);
    });

    const data = await fetchInsights(admin);

    expect(data.measuresAvailable).toBe(true);
    expect(data.people).toHaveLength(1200);
    expect(data.requests).toHaveLength(2400);
    expect(data.requests[0]).toEqual({
      groupId: "g-1",
      isNewcomer: true,
      status: "active",
      requestedAt: "2026-03-01T10:00:00Z",
      archivedAt: null,
      archiveReason: null,
      followUp: null,
      reachedOn: {
        reachedOut: "2026-03-02",
        spokenTo: "2026-03-04",
        attended: "2026-03-10",
      },
      inTime: {
        reachedOut: "hit",
        spokenTo: "hit",
        attended: "miss",
      },
    });

    // Only ONE paginated scan of dashboard_requests (3 pages of 1000 = 3 calls, 1 exact count)
    const requestCalls = calls.filter((c) => c.table === "dashboard_requests");
    expect(requestCalls).toHaveLength(3);
    expect(requestCalls.filter((c) => c.options?.count === "exact")).toHaveLength(1);
    expect(requestCalls[0].columns.split(",").map((s) => s.trim())).toHaveLength(14);

    // dashboard_people: 2 pages of 1000, 1 exact count
    const peopleCalls = calls.filter((c) => c.table === "dashboard_people");
    expect(peopleCalls).toHaveLength(2);
    expect(peopleCalls.filter((c) => c.options?.count === "exact")).toHaveLength(1);
  });

  it("fetchInsights falls back to 8 base columns with measuresAvailable=false on Postgres 42703", async () => {
    const requestRows = Array.from({ length: 1200 }, (_, i) => ({
      request_id: `r-${String(i).padStart(4, "0")}`,
      group_id: "g-1",
      newcomer: false,
      status: "pending",
      requested_at: "2026-03-01T10:00:00Z",
      archived_at: null,
      archive_reason: null,
      follow_up: "on_track",
    }));

    const { admin, calls } = createMockSupabase(async (call) => {
      const [from, to] = call.range ?? [0, 99999];
      if (call.table === "dashboard_people") {
        return { data: [], error: null, count: 0 };
      }
      if (call.table === "groups") {
        return { data: [], error: null, count: null };
      }
      if (call.table === "dashboard_requests") {
        if (call.columns.includes("reached_out_in_time")) {
          return {
            data: null,
            error: {
              code: "42703",
              message: "column dashboard_requests.reached_out_on does not exist",
            },
            count: null,
          };
        }
        return {
          data: requestRows.slice(from, to + 1),
          error: null,
          count: call.options?.count === "exact" ? requestRows.length : null,
        };
      }
      throw new Error(`Unexpected table ${call.table}`);
    });

    const data = await fetchInsights(admin);

    expect(data.measuresAvailable).toBe(false);
    expect(data.requests).toHaveLength(1200);
    expect(data.requests[0].reachedOn).toEqual({
      reachedOut: null,
      spokenTo: null,
      attended: null,
    });
    expect(data.requests[0].inTime).toEqual({
      reachedOut: null,
      spokenTo: null,
      attended: null,
    });

    const requestCalls = calls.filter((c) => c.table === "dashboard_requests");
    // 1 failed first-page attempt with 14 columns + 2 fallback pages with 8 columns
    expect(requestCalls).toHaveLength(3);
    expect(requestCalls[0].columns.split(",").map((s) => s.trim())).toHaveLength(14);
    expect(requestCalls[1].columns.split(",").map((s) => s.trim())).toHaveLength(8);
    expect(requestCalls[1].options).toEqual({ count: "exact" });
    expect(requestCalls[2].options).toBeUndefined();
  });

  it("fetchInsights rethrows non-42703 errors from dashboard_requests", async () => {
    const { admin } = createMockSupabase(async (call) => {
      if (call.table === "dashboard_requests") {
        return {
          data: null,
          error: { code: "42501", message: "permission denied" },
          count: null,
        };
      }
      return { data: [], error: null, count: 0 };
    });

    await expect(fetchInsights(admin)).rejects.toEqual({
      code: "42501",
      message: "permission denied",
    });
  });
});

// ---------------------------------------------------------------------------
// Benchmark: baseline sequential 500-row + dual Insights scan vs optimized
// ---------------------------------------------------------------------------

describe("pagination and Insights scan benchmark", () => {
  it("reduces round-trips, exact counts, total requests, and latency while returning identical data", async () => {
    const PEOPLE_COUNT = 2500;
    const REQUEST_COUNT = 6500;
    const SIMULATED_RTT_MS = 10;

    const peopleRows = Array.from({ length: PEOPLE_COUNT }, (_, i) => ({
      person_id: `p-${String(i).padStart(5, "0")}`,
      signed_up_at: "2026-03-01T10:00:00Z",
      newcomer: i % 3 === 0,
      outcome: "connected" as const,
      furthest_stage: 3 as const,
      plugged_in: true,
    }));

    const requestRows = Array.from({ length: REQUEST_COUNT }, (_, i) => ({
      request_id: `r-${String(i).padStart(5, "0")}`,
      group_id: `g-${i % 20}`,
      newcomer: i % 3 === 0,
      status: "active",
      requested_at: "2026-03-01T10:00:00Z",
      archived_at: null,
      archive_reason: null,
      follow_up: null,
      reached_out_on: "2026-03-02",
      spoken_to_on: "2026-03-04",
      attended_on: "2026-03-10",
      reached_out_in_time: "hit" as const,
      spoken_to_in_time: "hit" as const,
      attended_in_time: "hit" as const,
    }));

    const groupsRows = Array.from({ length: 20 }, (_, i) => ({
      id: `g-${i}`,
      title: `Group ${i}`,
      at_capacity: false,
    }));

    // Baseline implementation: BATCH=500 sequential, count:"exact" every page, dual dashboard_requests scan
    async function runBaselineInsights() {
      const BASELINE_BATCH = 500;
      let totalRequests = 0;
      let exactCounts = 0;
      let requestTableScans = 0;

      async function baselineFetchAll<T>(table: "people" | "requests" | "inTime"): Promise<T[]> {
        const source = table === "people" ? peopleRows : requestRows;
        const rows: T[] = [];
        let total = Infinity;
        while (rows.length < total) {
          totalRequests += 1;
          exactCounts += 1;
          if (table !== "people") requestTableScans += 1;
          await delay(SIMULATED_RTT_MS);
          const slice = source.slice(rows.length, rows.length + BASELINE_BATCH) as unknown as T[];
          if (slice.length === 0) break;
          rows.push(...slice);
          total = source.length;
        }
        return rows;
      }

      const t0 = performance.now();
      const [pRows, rRows, inTimeRows] = await Promise.all([
        baselineFetchAll<(typeof peopleRows)[number]>("people"),
        baselineFetchAll<(typeof requestRows)[number]>("requests"),
        baselineFetchAll<(typeof requestRows)[number]>("inTime"),
      ]);
      totalRequests += 1; // groups
      const elapsedMs = performance.now() - t0;

      const inTimeMap = new Map(inTimeRows.map((r) => [r.request_id, r]));
      const data = {
        people: pRows.map((p) => ({
          signedUpAt: p.signed_up_at,
          isNewcomer: p.newcomer,
          outcome: p.outcome,
          furthestStage: p.furthest_stage,
          pluggedIn: p.plugged_in,
        })),
        requests: rRows.map((r) => {
          const m = inTimeMap.get(r.request_id);
          return {
            groupId: r.group_id,
            isNewcomer: r.newcomer ?? false,
            status: r.status,
            requestedAt: r.requested_at,
            archivedAt: r.archived_at,
            archiveReason: r.archive_reason,
            followUp: r.follow_up,
            reachedOn: {
              reachedOut: m?.reached_out_on ?? null,
              spokenTo: m?.spoken_to_on ?? null,
              attended: m?.attended_on ?? null,
            },
            inTime: {
              reachedOut: m?.reached_out_in_time ?? null,
              spokenTo: m?.spoken_to_in_time ?? null,
              attended: m?.attended_in_time ?? null,
            },
          };
        }),
        groups: groupsRows.map((g) => ({
          id: g.id,
          name: g.title,
          atCapacity: g.at_capacity,
        })),
        measuresAvailable: true,
      };

      return { data, elapsedMs, totalRequests, exactCounts, requestTableScans };
    }

    const { admin, calls } = createMockSupabase(async (call) => {
      await delay(SIMULATED_RTT_MS);
      const [from, to] = call.range ?? [0, 99999];
      if (call.table === "dashboard_people") {
        return {
          data: peopleRows.slice(from, to + 1),
          error: null,
          count: call.options?.count === "exact" ? peopleRows.length : null,
        };
      }
      if (call.table === "dashboard_requests") {
        return {
          data: requestRows.slice(from, to + 1),
          error: null,
          count: call.options?.count === "exact" ? requestRows.length : null,
        };
      }
      return { data: groupsRows, error: null, count: null };
    });

    const baseline = await runBaselineInsights();

    const t0 = performance.now();
    const optimizedData = await fetchInsights(admin);
    const optimizedMs = performance.now() - t0;

    const optimizedTotalRequests = calls.length;
    const optimizedExactCounts = calls.filter((c) => c.options?.count === "exact").length;
    const optimizedRequestScans = calls.filter((c) => c.table === "dashboard_requests").length;

    // Exact data equivalence
    expect(optimizedData).toEqual(baseline.data);

    // Expected counts:
    // Baseline: people=5, requests=13, inTime=13, groups=1 => 32 requests, 31 exact counts, 26 dashboard_requests scans
    // Optimized: people=3, requests=7, groups=1 => 11 requests, 2 exact counts, 7 dashboard_requests scans
    expect(baseline.totalRequests).toBe(32);
    expect(baseline.exactCounts).toBe(31);
    expect(baseline.requestTableScans).toBe(26);

    expect(optimizedTotalRequests).toBe(11);
    expect(optimizedExactCounts).toBe(2);
    expect(optimizedRequestScans).toBe(7);

    // Round-trip depth for 6,500 rows drops from ceil(6500/500)=13 to 1 + ceil((7-1)/4)=3
    expect(optimizedMs).toBeLessThan(baseline.elapsedMs * 0.5);

    console.log(
      [
        `Benchmark (2,500 people, 6,500 requests, ${SIMULATED_RTT_MS}ms simulated RTT):`,
        `  Latency                 : ${baseline.elapsedMs.toFixed(1)}ms -> ${optimizedMs.toFixed(1)}ms (${(baseline.elapsedMs / optimizedMs).toFixed(1)}x faster)`,
        `  Total HTTP requests     : ${baseline.totalRequests} -> ${optimizedTotalRequests}`,
        `  Exact COUNT(*) queries  : ${baseline.exactCounts} -> ${optimizedExactCounts}`,
        `  dashboard_requests scans: ${baseline.requestTableScans} -> ${optimizedRequestScans}`,
      ].join("\n"),
    );
  });
});
