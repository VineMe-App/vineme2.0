import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminContextValue } from "@/lib/dashboard/admin-context";
import {
  fetchFollowUpById,
  fetchFollowUps,
  fetchGroups,
  fetchPendingRequestsForChart,
  NOTES_MEMBERSHIP_CHUNK_SIZE,
} from "@/lib/dashboard/queries";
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
};

function createMockSupabase(fixture: {
  requests: MockRequestRow[];
  notes: MockNoteRow[];
}) {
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

      return Promise.resolve({
        data,
        error: null,
        count: sorted.length,
      });
    };

    const builder = {
      select(columns: string) {
        selectCols = columns;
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

    const { supabase, queries } = createMockSupabase({ requests, notes });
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

    const singleMock = createMockSupabase({ requests, notes });
    const single = await fetchFollowUpById(makeAdmin(singleMock.supabase), "req-1");

    const listMock = createMockSupabase({ requests, notes });
    const all = await fetchFollowUps(makeAdmin(listMock.supabase));

    expect(single).toEqual(all.find((item) => item.id === "req-1"));
    expect(single?.notes).toEqual(["Invited to Thursday night"]);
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
      { op: "in", column: "note_type", values: ["manual", "journey_status_change"] },
      { op: "gte", column: "created_at", value: "2026-04-01T10:00:00.000Z" },
    ]);
  });

  it("fetchFollowUpById returns null without querying notes when request is missing or non-pending", async () => {
    const requests = [makeRequest({ request_id: "req-active", status: "active" })];
    const notes = [makeNote({ membership_id: "req-active" })];
    const { supabase, queries } = createMockSupabase({ requests, notes });

    const missing = await fetchFollowUpById(makeAdmin(supabase), "req-active");
    expect(missing).toBeNull();
    expect(queries).toHaveLength(1);
    expect(queries[0].table).toBe("dashboard_requests");
  });

  it("fetchFollowUps short-circuits with zero note queries when there are no pending requests", async () => {
    const requests = [makeRequest({ status: "active" })];
    const notes = [makeNote({ id: "hist-1" })];
    const { supabase, queries } = createMockSupabase({ requests, notes });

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

    const { supabase, queries } = createMockSupabase({ requests, notes });
    const result = await fetchFollowUps(makeAdmin(supabase));

    expect(result).toHaveLength(totalPending);
    expect(result.find((r) => r.id === "req-000")?.notes).toEqual([
      "Earliest request note",
    ]);
    expect(result.find((r) => r.id === "req-001")?.notes).toEqual([
      "Current note for req-001",
    ]);
    expect(result.find((r) => r.id === "req-249")?.notes).toEqual([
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
    const overviewMock = createMockSupabase(fixture);
    await fetchPendingRequestsForChart(makeAdmin(overviewMock.supabase));
    const overviewNoteQueries = overviewMock.queries.filter(
      (q) => q.table === "group_membership_notes",
    );
    expect(overviewNoteQueries).toHaveLength(0);

    // Single review: 1 request row + 2 note rows for pending-0
    const reviewMock = createMockSupabase(fixture);
    await fetchFollowUpById(makeAdmin(reviewMock.supabase), "pending-0");
    const reviewNoteQueries = reviewMock.queries.filter(
      (q) => q.table === "group_membership_notes",
    );
    expect(reviewNoteQueries).toHaveLength(1);
    expect(reviewNoteQueries[0].returnedRows).toBe(2);

    // Follow-ups list: 1 note query returning only the 10 pending notes (not 5,010 in 11 batches)
    const listMock = createMockSupabase(fixture);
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

type FixtureMembership = {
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
          .map((membership) => ({ member: membership.member }));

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
              role: 'leader',
              status: 'active',
              member: { name: 'Zara Patel', first_name: '  Zara  ' },
            },
            {
              role: 'leader',
              status: 'active',
              member: { name: 'Aaron Smith', first_name: '   ' },
            },
            {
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
      'group_memberships(member:users!group_memberships_user_id_fkey(name,first_name))'
    );
    expect(select).not.toContain('!inner');
    expect(select).not.toMatch(/group_memberships\([^)]*\b(role|status)\b/);

    // Sorted by pendingFollowUps descending, so group-1 (1 pending) comes first.
    expect(groups).toHaveLength(2);

    const northside = groups.find((group) => group.id === 'group-1');
    expect(northside?.leaders).toEqual([
      { name: 'Aaron Smith', firstName: 'Aaron Smith' },
      { name: 'Unnamed', firstName: 'Unnamed' },
      { name: 'Zara Patel', firstName: 'Zara' },
    ]);
    expect(northside?.members).toBe(1);
    expect(northside?.pendingFollowUps).toBe(1);

    // Group with zero active leaders stays in the result with leaders: [].
    const southside = groups.find((group) => group.id === 'group-2');
    expect(southside?.leaders).toEqual([]);
    expect(
      ledByLabel(southside?.leaders.map((leader) => leader.name) ?? [])
    ).toBe('No leader yet');
    expect(southside?.members).toBe(1);
    expect(southside?.pendingFollowUps).toBe(0);
  });
});
