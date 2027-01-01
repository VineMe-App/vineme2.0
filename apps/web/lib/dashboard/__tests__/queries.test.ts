import { performance } from "node:perf_hooks";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminContextValue } from "@/lib/dashboard/admin-context";
import {
  fetchAllRows,
  fetchFollowUpById,
  fetchFollowUps,
  fetchGroups,
  fetchInsights,
  fetchMembers,
  fetchPendingRequestsForChart,
  NOTES_MEMBERSHIP_CHUNK_SIZE,
} from "@/lib/dashboard/queries";
import type { FollowUp } from "@/lib/dashboard/types";
import { ledByLabel } from "@/lib/dashboard/utils";

type Filter =
  | { op: "eq"; column: string; value: unknown }
  | { op: "in"; column: string; values: unknown[] }
  | { op: "gte"; column: string; value: unknown };

type RecordedQuery = {
  table: string;
  select: string;
  filters: Filter[];
  orders: { column: string; ascending: boolean }[];
  range?: { from: number; to: number };
  maybeSingle: boolean;
  returnedRows: number;
  payloadBytes: number;
};

type MockRequestRow = {
  church_id: string;
  service_id: string | null;
  request_id: string;
  person_id: string;
  person_name: string | null;
  person_avatar_url: string | null;
  group_id: string;
  group_title: string;
  leaders: { id: string; name: string | null; avatar_url: string | null }[];
  role: string;
  status: string;
  stage: number | null;
  requested_at: string;
  reached_out_at: string | null;
  spoken_to_at: string | null;
  attended_at: string | null;
  last_action_at: string | null;
  limit_days: number | null;
  days_until_due: number | null;
  follow_up: "needs_first_contact" | "on_track" | "needs_attention" | null;
};

type MockNoteRow = {
  id: string;
  church_id: string;
  membership_id: string;
  note_type: string;
  note_text: string | null;
  new_journey_status: number | null;
  created_at: string;
  spoken_to?: boolean;
  acted_as?: string;
};

function createFollowUpMockSupabase(fixture: {
  requests: MockRequestRow[];
  notes: MockNoteRow[];
}, missingNoteColumns: string[] = []) {
  const queries: RecordedQuery[] = [];

  function matchesFilter(
    table: string,
    row: Record<string, unknown>,
    filter: Filter,
  ): boolean {
    const column =
      table === "group_membership_notes" && filter.column === "groups.church_id"
        ? "church_id"
        : filter.column;
    const value = row[column];
    if (filter.op === "eq") return value === filter.value;
    if (filter.op === "in") return filter.values.includes(value);
    if (filter.op === "gte") {
      return String(value ?? "") >= String(filter.value ?? "");
    }
    return true;
  }

  function projectRow(
    table: string,
    row: Record<string, unknown>,
    select: string,
  ): Record<string, unknown> {
    const cols = select
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const out: Record<string, unknown> = {};
    for (const col of cols) {
      if (col.startsWith("groups!inner(")) {
        out.groups = { church_id: row.church_id };
      } else {
        out[col] = row[col];
      }
    }
    if (table === "dashboard_requests" && cols.length === 0) return { ...row };
    return out;
  }

  function createBuilder(table: string) {
    let selectCols = "";
    let selectOptions: { count?: string } | undefined;
    const filters: Filter[] = [];
    const orders: { column: string; ascending: boolean }[] = [];
    let rangeArg: { from: number; to: number } | undefined;
    let isMaybeSingle = false;

    const execute = () => {
      const source =
        table === "dashboard_requests"
          ? (fixture.requests as unknown as Record<string, unknown>[])
          : table === "group_membership_notes"
            ? (fixture.notes as unknown as Record<string, unknown>[])
            : [];

      const filtered = source.filter((row) =>
        filters.every((filter) => matchesFilter(table, row, filter)),
      );

      const sorted = [...filtered].sort((a, b) => {
        for (const order of orders) {
          const av = String(a[order.column] ?? "");
          const bv = String(b[order.column] ?? "");
          const cmp = av.localeCompare(bv);
          if (cmp !== 0) return order.ascending ? cmp : -cmp;
        }
        return 0;
      });

      const sliced = rangeArg
        ? sorted.slice(rangeArg.from, rangeArg.to + 1)
        : sorted;
      const projected = sliced.map((row) => projectRow(table, row, selectCols));

      const data = isMaybeSingle ? (projected[0] ?? null) : projected;
      const payloadBytes = Buffer.byteLength(JSON.stringify(data), "utf8");

      queries.push({
        table,
        select: selectCols,
        filters: [...filters],
        orders: [...orders],
        range: rangeArg ? { ...rangeArg } : undefined,
        maybeSingle: isMaybeSingle,
        returnedRows: isMaybeSingle ? (data ? 1 : 0) : projected.length,
        payloadBytes,
      });

      if (
        table === "group_membership_notes" &&
        missingNoteColumns.some((column) => selectCols.includes(column))
      ) {
        return Promise.resolve({
          data: null,
          error: { code: "42703" },
          count: null,
        });
      }

      return Promise.resolve({
        data,
        error: null,
        count: selectOptions?.count === "exact" ? sorted.length : null,
      });
    };

    const builder = {
      select(columns: string, options?: { count?: string }) {
        selectCols = columns;
        selectOptions = options;
        return builder;
      },
      eq(column: string, value: unknown) {
        filters.push({ op: "eq", column, value });
        return builder;
      },
      in(column: string, values: unknown[]) {
        filters.push({ op: "in", column, values: [...values] });
        return builder;
      },
      gte(column: string, value: unknown) {
        filters.push({ op: "gte", column, value });
        return builder;
      },
      order(column: string, options?: { ascending?: boolean }) {
        orders.push({ column, ascending: options?.ascending ?? true });
        return builder;
      },
      range(from: number, to: number) {
        rangeArg = { from, to };
        return execute();
      },
      maybeSingle() {
        isMaybeSingle = true;
        return execute();
      },
    };

    return builder;
  }

  return {
    supabase: {
      from(table: string) {
        return createBuilder(table);
      },
    } as unknown as AdminContextValue["supabase"],
    queries,
  };
}

function makeAdmin(
  supabase: AdminContextValue["supabase"],
  overrides: Partial<AdminContextValue> = {},
): AdminContextValue {
  return {
    supabase,
    userId: "admin-1",
    firstName: "Sam",
    fullName: "Sam Admin",
    avatarUrl: null,
    churchId: "church-1",
    churchName: "St Jude",
    churches: [{ id: "church-1", name: "St Jude" }],
    switchChurch: () => {},
    serviceId: null,
    serviceName: null,
    ...overrides,
  };
}

function makeRequest(overrides: Partial<MockRequestRow> = {}): MockRequestRow {
  return {
    church_id: "church-1",
    service_id: "service-1",
    request_id: "req-1",
    person_id: "person-1",
    person_name: "Alex Smith",
    person_avatar_url: "https://example.com/alex.png",
    group_id: "group-1",
    group_title: "North Alpha",
    leaders: [
      { id: "leader-1", name: "Jordan", avatar_url: null },
      { id: "leader-2", name: "Taylor", avatar_url: null },
    ],
    role: "member",
    status: "pending",
    stage: 2,
    requested_at: "2026-04-01T10:00:00.000Z",
    reached_out_at: "2026-04-02T10:00:00.000Z",
    spoken_to_at: "2026-04-05T10:00:00.000Z",
    attended_at: null,
    last_action_at: "2026-04-05T10:00:00.000Z",
    limit_days: 14,
    days_until_due: -3,
    follow_up: "needs_attention",
    ...overrides,
  };
}

function makeNote(overrides: Partial<MockNoteRow> = {}): MockNoteRow {
  return {
    id: "note-1",
    church_id: "church-1",
    membership_id: "req-1",
    note_type: "manual",
    note_text: "Spoke after service",
    new_journey_status: null,
    created_at: "2026-04-06T12:00:00.000Z",
    ...overrides,
  };
}

/** The saved leader notes in a request's history, oldest first. */
function savedNotes(person: FollowUp | null | undefined) {
  return person?.history
    ?.filter((entry) => entry.kind === "note")
    .map((entry) => entry.text);
}

describe("dashboard follow-up queries", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-20T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fetchPendingRequestsForChart queries only dashboard_requests with inScope and zero note queries", async () => {
    const requests = [
      makeRequest({ request_id: "req-1", service_id: "service-1" }),
      makeRequest({
        request_id: "req-2",
        service_id: "service-2",
        group_title: "South Beta",
      }),
      makeRequest({
        request_id: "req-3",
        service_id: "service-1",
        status: "active",
      }),
    ];
    const notes = [makeNote({ id: "note-1", membership_id: "req-1" })];

    const { supabase, queries } = createFollowUpMockSupabase({ requests, notes });
    const admin = makeAdmin(supabase, { serviceId: "service-1" });

    const chartItems = await fetchPendingRequestsForChart(admin);
    const fullFollowUps = await fetchFollowUps(admin);

    const chartQueries = queries.slice(0, 1);
    expect(chartQueries).toHaveLength(1);
    expect(chartQueries[0].table).toBe("dashboard_requests");
    expect(chartQueries[0].select).toBe(
      "request_id, group_title, stage, reached_out_at, spoken_to_at, attended_at, follow_up",
    );
    expect(chartQueries[0].filters).toEqual([
      { op: "eq", column: "church_id", value: "church-1" },
      { op: "eq", column: "service_id", value: "service-1" },
      { op: "eq", column: "status", value: "pending" },
    ]);

    expect(
      chartQueries.filter((q) => q.table === "group_membership_notes"),
    ).toHaveLength(0);

    expect(chartItems).toEqual(
      fullFollowUps.map(({ group, followUp, progress }) => ({
        group,
        followUp,
        progress,
      })),
    );
  });

  it("fetchFollowUpById scopes both queries to one request and matches fetchFollowUps output", async () => {
    const requests = [
      makeRequest({ request_id: "req-1", requested_at: "2026-04-01T10:00:00.000Z" }),
      makeRequest({ request_id: "req-2", person_id: "person-2", person_name: "Other" }),
    ];
    const notes = [
      makeNote({
        id: "old-note",
        membership_id: "req-1",
        note_type: "manual",
        note_text: "From an older archived attempt",
        created_at: "2026-03-15T10:00:00.000Z",
      }),
      makeNote({
        id: "journey-1",
        membership_id: "req-1",
        note_type: "journey_status_change",
        note_text: "Moved to spoken to",
        new_journey_status: 2,
        created_at: "2026-04-05T10:00:00.000Z",
      }),
      makeNote({
        id: "manual-1",
        membership_id: "req-1",
        note_type: "manual",
        note_text: "Invited to Thursday night",
        created_at: "2026-04-06T10:00:00.000Z",
      }),
      makeNote({
        id: "other-note",
        membership_id: "req-2",
        note_type: "manual",
        note_text: "Belongs to another request",
        created_at: "2026-04-07T10:00:00.000Z",
      }),
    ];

    const singleMock = createFollowUpMockSupabase({ requests, notes });
    const single = await fetchFollowUpById(makeAdmin(singleMock.supabase), "req-1");

    const listMock = createFollowUpMockSupabase({ requests, notes });
    const all = await fetchFollowUps(makeAdmin(listMock.supabase));

    expect(single).toEqual(all.find((item) => item.id === "req-1"));
    expect(savedNotes(single)).toEqual(["Invited to Thursday night"]);
    expect(single?.lastUpdateNote).toBe("Moved to spoken to");

    expect(singleMock.queries).toHaveLength(2);
    expect(singleMock.queries[0].table).toBe("dashboard_requests");
    expect(singleMock.queries[0].maybeSingle).toBe(true);
    expect(singleMock.queries[0].filters).toContainEqual({
      op: "eq",
      column: "request_id",
      value: "req-1",
    });
    expect(singleMock.queries[0].filters).toContainEqual({
      op: "eq",
      column: "status",
      value: "pending",
    });

    expect(singleMock.queries[1].table).toBe("group_membership_notes");
    expect(singleMock.queries[1].filters).toEqual([
      { op: "eq", column: "groups.church_id", value: "church-1" },
      { op: "eq", column: "membership_id", value: "req-1" },
      {
        op: "in",
        column: "note_type",
        values: [
          "manual",
          "journey_status_change",
          "request_approved",
          "request_archived",
          "member_left",
          "role_change",
          "clergy_note",
        ],
      },
      { op: "gte", column: "created_at", value: "2026-04-01T10:00:00.000Z" },
    ]);
  });

  it("marks clergy notes and admins' changes in the history", async () => {
    const at = (day: number) => `2026-04-0${day}T10:00:00.000Z`;
    const { supabase } = createFollowUpMockSupabase({
      requests: [makeRequest()],
      notes: [
        makeNote({ id: "1", note_type: "clergy_note", note_text: "Left a voicemail", created_at: at(2), acted_as: "admin" }),
        makeNote({ id: "2", note_type: "clergy_note", note_text: "Spoke to them", created_at: at(3), acted_as: "admin", spoken_to: true }),
        makeNote({ id: "3", note_type: "clergy_note", note_text: "Coming on Tuesday", created_at: at(4), acted_as: "admin", spoken_to: true }),
        makeNote({ id: "4", note_type: "journey_status_change", note_text: "Spoken to", new_journey_status: 2, created_at: at(5), acted_as: "admin" }),
        makeNote({ id: "5", note_text: "Leader note", created_at: at(6), acted_as: "leader" }),
      ],
    });

    const person = await fetchFollowUpById(makeAdmin(supabase), "req-1");

    expect(
      person?.history
        ?.slice(1)
        .map(({ title, text, byClergy }) => [title, text, byClergy]),
    ).toEqual([
      ["Clergy note", "Left a voicemail", true],
      ["Spoke to Alex Smith", "", true],
      ["Spoke to Alex Smith", "Coming on Tuesday", true],
      [undefined, "Spoken to", true],
      [undefined, "Leader note", undefined],
    ]);
  });

  it("still shows notes where the database has no clergy note columns yet", async () => {
    const { supabase, queries } = createFollowUpMockSupabase(
      { requests: [makeRequest()], notes: [makeNote()] },
      ["spoken_to", "acted_as"],
    );

    const person = await fetchFollowUpById(makeAdmin(supabase), "req-1");
    const [listed] = await fetchFollowUps(makeAdmin(supabase));

    expect(savedNotes(person)).toEqual(["Spoke after service"]);
    expect(savedNotes(listed)).toEqual(["Spoke after service"]);
    expect(
      queries.filter((query) => query.select.includes("acted_as")),
    ).toHaveLength(2);
  });

  it("fetchFollowUpById returns null without querying notes when request is missing or non-pending", async () => {
    const requests = [makeRequest({ request_id: "req-active", status: "active" })];
    const notes = [makeNote({ membership_id: "req-active" })];
    const { supabase, queries } = createFollowUpMockSupabase({ requests, notes });

    const missing = await fetchFollowUpById(makeAdmin(supabase), "req-active");
    expect(missing).toBeNull();
    expect(queries).toHaveLength(1);
    expect(queries[0].table).toBe("dashboard_requests");
  });

  it("fetchFollowUps short-circuits with zero note queries when there are no pending requests", async () => {
    const requests = [makeRequest({ status: "active" })];
    const notes = [makeNote({ id: "hist-1" })];
    const { supabase, queries } = createFollowUpMockSupabase({ requests, notes });

    const result = await fetchFollowUps(makeAdmin(supabase));
    expect(result).toEqual([]);
    expect(queries).toHaveLength(1);
    expect(queries[0].table).toBe("dashboard_requests");
  });

  it("fetchFollowUps chunks membership_id filters and applies minRequestedAt + per-row requested_at filtering", async () => {
    const totalPending = NOTES_MEMBERSHIP_CHUNK_SIZE * 2 + 50; // 250 pending requests
    const requests: MockRequestRow[] = Array.from(
      { length: totalPending },
      (_, index) =>
        makeRequest({
          request_id: `req-${String(index).padStart(3, "0")}`,
          person_id: `person-${index}`,
          person_name: `Person ${index}`,
          requested_at:
            index === 0
              ? "2026-04-01T00:00:00.000Z"
              : "2026-04-10T00:00:00.000Z",
        }),
    );

    const notes: MockNoteRow[] = [
      // Valid note for earliest request
      makeNote({
        id: "n-0",
        membership_id: "req-000",
        note_text: "Earliest request note",
        created_at: "2026-04-02T00:00:00.000Z",
      }),
      // Note after minRequestedAt (Apr 1) but BEFORE req-001's requested_at (Apr 10): must be excluded by per-row filter
      makeNote({
        id: "n-1-stale",
        membership_id: "req-001",
        note_text: "Stale note from earlier request",
        created_at: "2026-04-05T00:00:00.000Z",
      }),
      // Valid note for req-001
      makeNote({
        id: "n-1-valid",
        membership_id: "req-001",
        note_text: "Current note for req-001",
        created_at: "2026-04-12T00:00:00.000Z",
      }),
      // Valid note in third chunk
      makeNote({
        id: "n-249",
        membership_id: "req-249",
        note_text: "Third chunk note",
        created_at: "2026-04-15T00:00:00.000Z",
      }),
    ];

    const { supabase, queries } = createFollowUpMockSupabase({ requests, notes });
    const result = await fetchFollowUps(makeAdmin(supabase));

    expect(result).toHaveLength(totalPending);
    expect(savedNotes(result.find((r) => r.id === "req-000"))).toEqual([
      "Earliest request note",
    ]);
    expect(savedNotes(result.find((r) => r.id === "req-001"))).toEqual([
      "Current note for req-001",
    ]);
    expect(savedNotes(result.find((r) => r.id === "req-249"))).toEqual([
      "Third chunk note",
    ]);

    const noteQueries = queries.filter(
      (q) => q.table === "group_membership_notes",
    );
    expect(noteQueries).toHaveLength(3);

    const chunkSizes = noteQueries.map((q) => {
      const inFilter = q.filters.find(
        (f): f is Extract<Filter, { op: "in" }> =>
          f.op === "in" && f.column === "membership_id",
      );
      return inFilter?.values.length ?? 0;
    });
    expect(chunkSizes).toEqual([100, 100, 50]);

    for (const q of noteQueries) {
      expect(q.filters).toContainEqual({
        op: "gte",
        column: "created_at",
        value: "2026-04-01T00:00:00.000Z",
      });
    }
  });

  it("keeps request counts and payload sizes bounded regardless of historical non-pending church notes", async () => {
    const pendingCount = 5;
    const historicalNoteCount = 5000;

    const pendingRequests: MockRequestRow[] = Array.from(
      { length: pendingCount },
      (_, i) =>
        makeRequest({
          request_id: `pending-${i}`,
          person_id: `person-${i}`,
          requested_at: "2026-04-10T00:00:00.000Z",
        }),
    );

    const pendingNotes: MockNoteRow[] = Array.from(
      { length: pendingCount * 2 },
      (_, i) =>
        makeNote({
          id: `pending-note-${i}`,
          membership_id: `pending-${i % pendingCount}`,
          note_text: `Active follow-up note ${i}`,
          created_at: "2026-04-12T00:00:00.000Z",
        }),
    );

    const historicalNotes: MockNoteRow[] = Array.from(
      { length: historicalNoteCount },
      (_, i) =>
        makeNote({
          id: `historical-note-${i}`,
          membership_id: `archived-${i % 1000}`,
          note_text: `Historical church note ${i} with conversation summary text`,
          created_at: "2025-01-15T00:00:00.000Z",
        }),
    );

    const fixture = {
      requests: pendingRequests,
      notes: [...historicalNotes, ...pendingNotes],
    };

    // Overview chart: 0 note queries, 0 note bytes
    const overviewMock = createFollowUpMockSupabase(fixture);
    await fetchPendingRequestsForChart(makeAdmin(overviewMock.supabase));
    const overviewNoteQueries = overviewMock.queries.filter(
      (q) => q.table === "group_membership_notes",
    );
    expect(overviewNoteQueries).toHaveLength(0);

    // Single review: 1 request row + 2 note rows for pending-0
    const reviewMock = createFollowUpMockSupabase(fixture);
    await fetchFollowUpById(makeAdmin(reviewMock.supabase), "pending-0");
    const reviewNoteQueries = reviewMock.queries.filter(
      (q) => q.table === "group_membership_notes",
    );
    expect(reviewNoteQueries).toHaveLength(1);
    expect(reviewNoteQueries[0].returnedRows).toBe(2);

    // Follow-ups list: 1 note query returning only the 10 pending notes (not 5,010 in 11 batches)
    const listMock = createFollowUpMockSupabase(fixture);
    await fetchFollowUps(makeAdmin(listMock.supabase));
    const listNoteQueries = listMock.queries.filter(
      (q) => q.table === "group_membership_notes",
    );
    expect(listNoteQueries).toHaveLength(1);
    expect(listNoteQueries[0].returnedRows).toBe(pendingCount * 2);

    const unboundedPayloadBytes = Buffer.byteLength(
      JSON.stringify(fixture.notes),
      "utf8",
    );
    expect(listNoteQueries[0].payloadBytes).toBeLessThan(
      unboundedPayloadBytes / 100,
    );
  });
});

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
        gte(col: string, val: unknown) {
          state.filters.push({ op: "gte", col, val });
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
        case "dashboard_requests":
          return sliceOf(requestsDataset);
        case "group_membership_notes": {
          const membershipFilter = call.filters.find(
            (filter) => filter.op === "in" && filter.col === "membership_id",
          );
          const filteredNotes = Array.isArray(membershipFilter?.val)
            ? notesDataset.filter((note) =>
                (membershipFilter.val as string[]).includes(note.membership_id),
              )
            : notesDataset;
          return sliceOf(filteredNotes);
        }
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
    expect(groups[0].pendingRequests).toBe(requestCount);

    const followUps = await fetchFollowUps(admin);
    expect(followUps).toHaveLength(requestCount);
    expect(savedNotes(followUps[0])).toEqual(["Note 0"]);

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

// ---------------------------------------------------------------------------
// fetchGroups PostgREST embedded filtering tests
// ---------------------------------------------------------------------------

type FixtureMembership = {
  user_id?: string;
  role: 'leader' | 'member';
  status: 'active' | 'pending' | 'inactive' | 'archived';
  member: {
    name: string | null;
    first_name: string | null;
  };
};

type FixtureGroup = {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  whatsapp_link: string | null;
  meeting_day: string | null;
  meeting_time: string | null;
  at_capacity: boolean;
  status: 'approved' | 'closed';
  location: {
    name?: string;
    address?: string;
    coordinates?: {
      latitude?: number | null;
      longitude?: number | null;
    };
  } | null;
  group_memberships: FixtureMembership[];
};

type FixtureRequest = {
  request_id: string;
  group_id: string;
  person_name: string | null;
  person_avatar_url: string | null;
  role: string;
  status: string;
};

function createTestHarness(fixtures: {
  groups: FixtureGroup[];
  requests: FixtureRequest[];
}) {
  const capturedUrls: URL[] = [];

  const mockFetch: typeof fetch = async (input) => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const url = new URL(rawUrl);
    capturedUrls.push(url);

    if (url.pathname.endsWith('/rest/v1/groups')) {
      const statusFilter = url.searchParams.get('group_memberships.status');
      const roleFilter = url.searchParams.get('group_memberships.role');

      const payload = fixtures.groups.map((group) => {
        const filteredMemberships = group.group_memberships
          .filter((membership) => {
            if (statusFilter?.startsWith('eq.')) {
              if (membership.status !== statusFilter.slice(3)) return false;
            }
            if (roleFilter?.startsWith('eq.')) {
              if (membership.role !== roleFilter.slice(3)) return false;
            }
            return true;
          })
          .map((membership) => ({
            user_id: membership.user_id,
            member: membership.member,
          }));

        return {
          ...group,
          group_memberships: filteredMemberships,
        };
      });

      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    if (url.pathname.endsWith('/rest/v1/dashboard_requests')) {
      const count = fixtures.requests.length;
      const contentRange = count === 0 ? '*/0' : `0-${count - 1}/${count}`;

      return new Response(JSON.stringify(fixtures.requests), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'content-range': contentRange,
        },
      });
    }

    throw new Error(`Unexpected request URL: ${url.toString()}`);
  };

  const supabase = createClient(
    'https://example.supabase.co',
    'test-anon-key',
    {
      global: { fetch: mockFetch },
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );

  const admin: AdminContextValue = {
    supabase,
    userId: 'admin-1',
    churchId: 'church-1',
    churchName: "St Luke's",
    serviceId: 'service-1',
    serviceName: '10am',
    firstName: 'Alex',
    fullName: 'Alex Morgan',
    avatarUrl: null,
    churches: [{ id: 'church-1', name: "St Luke's" }],
    switchChurch: () => {},
  };

  return { admin, capturedUrls };
}

describe('fetchGroups', () => {
  it('filters embedded group_memberships to active leaders via PostgREST without !inner', async () => {
    const { admin, capturedUrls } = createTestHarness({
      groups: [
        {
          id: 'group-1',
          title: 'Northside',
          description: 'Weekly study',
          image_url: null,
          whatsapp_link: null,
          meeting_day: 'Tuesday',
          meeting_time: '19:30:00',
          at_capacity: false,
          status: 'approved',
          location: { name: 'Northside', address: '1 High St' },
          group_memberships: [
            {
              user_id: 'user-zara',
              role: 'leader',
              status: 'active',
              member: { name: 'Zara Patel', first_name: '  Zara  ' },
            },
            {
              user_id: 'user-aaron',
              role: 'leader',
              status: 'active',
              member: { name: 'Aaron Smith', first_name: '   ' },
            },
            {
              user_id: 'user-unnamed',
              role: 'leader',
              status: 'active',
              member: { name: null, first_name: null },
            },
            {
              role: 'member',
              status: 'active',
              member: { name: 'Active Member', first_name: 'Active' },
            },
            {
              role: 'leader',
              status: 'inactive',
              member: { name: 'Inactive Leader', first_name: 'Inactive' },
            },
            {
              role: 'leader',
              status: 'archived',
              member: { name: 'Archived Leader', first_name: 'Archived' },
            },
            {
              role: 'leader',
              status: 'pending',
              member: { name: 'Pending Leader', first_name: 'Pending' },
            },
          ],
        },
        {
          id: 'group-2',
          title: 'Southside',
          description: null,
          image_url: null,
          whatsapp_link: null,
          meeting_day: null,
          meeting_time: null,
          at_capacity: true,
          status: 'closed',
          location: null,
          group_memberships: [
            {
              role: 'member',
              status: 'active',
              member: { name: 'Only Member', first_name: 'Only' },
            },
            {
              role: 'leader',
              status: 'archived',
              member: { name: 'Former Leader', first_name: 'Former' },
            },
          ],
        },
      ],
      requests: [
        {
          request_id: 'req-1',
          group_id: 'group-1',
          person_name: 'Zara Patel',
          person_avatar_url: null,
          role: 'leader',
          status: 'active',
        },
        {
          request_id: 'req-2',
          group_id: 'group-1',
          person_name: 'Pending Guest',
          person_avatar_url: null,
          role: 'member',
          status: 'pending',
        },
        {
          request_id: 'req-3',
          group_id: 'group-2',
          person_name: 'Only Member',
          person_avatar_url: null,
          role: 'member',
          status: 'active',
        },
      ],
    });

    const groups = await fetchGroups(admin);

    const groupsUrl = capturedUrls.find((url) =>
      url.pathname.endsWith('/rest/v1/groups')
    );
    expect(groupsUrl).toBeDefined();
    expect(groupsUrl?.searchParams.get('church_id')).toBe('eq.church-1');
    expect(groupsUrl?.searchParams.get('status')).toBe('in.(approved,closed)');
    expect(groupsUrl?.searchParams.get('group_memberships.status')).toBe(
      'eq.active'
    );
    expect(groupsUrl?.searchParams.get('group_memberships.role')).toBe(
      'eq.leader'
    );

    const select = groupsUrl?.searchParams.get('select') ?? '';
    expect(select).toContain(
      'group_memberships(user_id,member:users!group_memberships_user_id_fkey(name,first_name,avatar_url))'
    );
    expect(select).not.toContain('!inner');
    expect(select).not.toMatch(/group_memberships\([^)]*\b(role|status)\b/);

    // Sorted by compareByAttention, so group-1 (1 pending) comes first.
    expect(groups).toHaveLength(2);

    const northside = groups.find((group) => group.id === 'group-1');
    expect(northside?.leaders).toEqual([
      { id: 'user-aaron', name: 'Aaron Smith', firstName: 'Aaron Smith', avatarUrl: null },
      { id: 'user-unnamed', name: 'Unnamed', firstName: 'Unnamed', avatarUrl: null },
      { id: 'user-zara', name: 'Zara Patel', firstName: 'Zara', avatarUrl: null },
    ]);
    expect(northside?.members).toBe(1);
    expect(northside?.pendingRequests).toBe(1);

    // Group with zero active leaders stays in the result with leaders: [].
    const southside = groups.find((group) => group.id === 'group-2');
    expect(southside?.leaders).toEqual([]);
    expect(
      ledByLabel(southside?.leaders.map((leader) => leader.name) ?? [])
    ).toBe('No leader yet');
    expect(southside?.members).toBe(1);
    expect(southside?.pendingRequests).toBe(0);
  });
});
