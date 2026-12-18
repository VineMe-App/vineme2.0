import { describe, expect, it, vi } from "vitest";
import type { AdminContextValue } from "@/lib/dashboard/admin-context";
import {
  fetchMember,
  fetchMemberDetail,
  fetchMembers,
  fetchOverview,
} from "@/lib/dashboard/queries";

function makePersonRow(overrides: Record<string, unknown> = {}) {
  return {
    person_id: "u-1",
    person_name: "Alice Smith",
    person_avatar_url: null,
    signed_up_at: "2026-01-15T10:00:00Z",
    is_new: true,
    newcomer: true,
    is_admin: false,
    is_leader: false,
    outcome: "connected",
    needs_help: false,
    current_group_title: "North Alpha",
    ...overrides,
  };
}

describe("dashboard member queries", () => {
  it("fetchMembers queries only dashboard_people with current_group_title and never queries users", async () => {
    const tablesQueried: string[] = [];
    const selectedColumns: string[] = [];

    const rows = [
      makePersonRow({
        person_id: "u-1",
        person_name: "Alice Smith",
        current_group_title: "North Alpha",
      }),
      makePersonRow({
        person_id: "u-2",
        person_name: "Bob Jones",
        outcome: "no_requests",
        current_group_title: null,
      }),
    ];

    const supabase = {
      from: vi.fn((table: string) => {
        tablesQueried.push(table);
        const chain = {
          select: vi.fn((cols: string) => {
            selectedColumns.push(cols);
            return chain;
          }),
          eq: vi.fn(() => chain),
          order: vi.fn(() => chain),
          range: vi.fn(() =>
            Promise.resolve({ data: rows, error: null, count: rows.length }),
          ),
        };
        return chain;
      }),
    };

    const admin = {
      supabase,
      churchId: "church-1",
      serviceId: "service-1",
    } as unknown as AdminContextValue;

    const members = await fetchMembers(admin);

    expect(tablesQueried).toEqual(["dashboard_people"]);
    expect(selectedColumns[0]).toContain("current_group_title");
    expect(selectedColumns[0]).not.toContain("bio");
    expect(selectedColumns[0]).not.toContain("group_memberships");
    expect(members).toHaveLength(2);
    expect(members[0].group).toBe("North Alpha");
    expect(members[1].group).toBe("Unassigned");
  });

  it("fetchOverview uses current_group_title from dashboard_people and never queries users", async () => {
    const tablesQueried: string[] = [];
    const recentRows = [
      makePersonRow({
        person_id: "u-1",
        current_group_title: "Tuesday Group",
      }),
      makePersonRow({
        person_id: "u-2",
        current_group_title: null,
      }),
    ];

    const supabase = {
      from: vi.fn((table: string) => {
        tablesQueried.push(table);
        let isHead = false;
        const chain = {
          select: vi.fn((_cols: string, opts?: { head?: boolean }) => {
            isHead = Boolean(opts?.head);
            return chain;
          }),
          eq: vi.fn(() => chain),
          order: vi.fn(() => chain),
          limit: vi.fn(() => Promise.resolve({ data: recentRows, error: null })),
          then: (
            resolve: (value: { data: null; error: null; count: number }) => void,
          ) => {
            if (isHead) {
              resolve({ data: null, error: null, count: 42 });
            }
          },
        };
        return chain;
      }),
    };

    const admin = {
      supabase,
      churchId: "church-1",
      serviceId: "service-1",
    } as unknown as AdminContextValue;

    const overview = await fetchOverview(admin);

    expect(tablesQueried).not.toContain("users");
    expect(overview.members.map((m) => m.group)).toEqual([
      "Tuesday Group",
      "Unassigned",
    ]);
  });

  it("fetchMember queries only dashboard_people for a single userId", async () => {
    const tablesQueried: string[] = [];
    const supabase = {
      from: vi.fn((table: string) => {
        tablesQueried.push(table);
        const chain = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          maybeSingle: vi.fn(() =>
            Promise.resolve({
              data: makePersonRow({
                person_id: "u-9",
                current_group_title: "Central Group",
              }),
              error: null,
            }),
          ),
        };
        return chain;
      }),
    };

    const admin = {
      supabase,
      churchId: "church-1",
      serviceId: "service-1",
    } as unknown as AdminContextValue;

    const member = await fetchMember(admin, "u-9");

    expect(tablesQueried).toEqual(["dashboard_people"]);
    expect(member?.id).toBe("u-9");
    expect(member?.group).toBe("Central Group");
  });

  it("fetchMemberDetail queries users only for the requested userId and sorts memberships newest first", async () => {
    const inCalls: [string, string[]][] = [];
    const supabase = {
      from: vi.fn((table: string) => {
        expect(table).toBe("users");
        const chain = {
          select: vi.fn(() => chain),
          in: vi.fn((col: string, ids: string[]) => {
            inCalls.push([col, ids]);
            return Promise.resolve({
              data: [
                {
                  id: "u-42",
                  bio: "  Loves hospitality and music.  ",
                  group_memberships: [
                    {
                      id: "m-old",
                      role: "member",
                      status: "archived",
                      journey_status: 1,
                      created_at: "2025-01-10T09:00:00Z",
                      groups: { title: "Old Group", status: "closed" },
                    },
                    {
                      id: "m-new",
                      role: "leader",
                      status: "active",
                      journey_status: 3,
                      created_at: "2026-02-01T09:00:00Z",
                      groups: { title: "Current Group", status: "approved" },
                    },
                  ],
                },
              ],
              error: null,
            });
          }),
        };
        return chain;
      }),
    };

    const admin = {
      supabase,
      churchId: "church-1",
      serviceId: "service-1",
    } as unknown as AdminContextValue;

    const detail = await fetchMemberDetail(admin, "u-42");

    expect(inCalls).toEqual([["id", ["u-42"]]]);
    expect(detail.bio).toBe("Loves hospitality and music.");
    expect(detail.memberships).toEqual([
      {
        id: "m-new",
        group: "Current Group",
        groupClosed: false,
        role: "leader",
        status: "active",
        stage: 3,
      },
      {
        id: "m-old",
        group: "Old Group",
        groupClosed: true,
        role: "member",
        status: "archived",
        stage: 1,
      },
    ]);
  });
});
