import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import type { AdminContextValue } from '@/lib/dashboard/admin-context';
import { fetchGroups } from '@/lib/dashboard/queries';
import { ledByLabel } from '@/lib/dashboard/utils';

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
