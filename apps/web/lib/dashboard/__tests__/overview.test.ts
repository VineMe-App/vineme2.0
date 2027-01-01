import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AdminContextValue } from '@/lib/dashboard/admin-context';
import { fetchOverview } from '@/lib/dashboard/queries';

const people = [
  {
    person_id: 'p1',
    signed_up_at: '2026-04-20T09:00:00+00:00',
    needs_help: true,
  },
  {
    person_id: 'p2',
    signed_up_at: '2026-04-19T09:00:00+00:00',
    needs_help: false,
  },
  {
    person_id: 'p3',
    signed_up_at: '2026-01-01T09:00:00+00:00',
    needs_help: true,
  },
];
const old = '2026-03-01T09:00:00+00:00';
const thisWeek = '2026-04-21T09:00:00+00:00';
const requests = [
  {
    status: 'pending',
    follow_up: 'needs_attention',
    requested_at: old,
    added_at: null,
    archived_at: null,
  },
  {
    status: 'pending',
    follow_up: 'on_track',
    requested_at: thisWeek,
    added_at: null,
    archived_at: null,
  },
  {
    status: 'active',
    follow_up: null,
    requested_at: old,
    added_at: thisWeek,
    archived_at: null,
  },
  {
    status: 'archived',
    follow_up: null,
    requested_at: thisWeek,
    added_at: null,
    archived_at: thisWeek,
  },
];
const groups = [
  { id: 'g1', at_capacity: true },
  { id: 'g2', at_capacity: false },
  { id: 'g3', at_capacity: null },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // A Wednesday; the week started on Monday 20 April.
  vi.setSystemTime(new Date('2026-04-22T12:00:00.000Z'));
});
afterEach(() => vi.useRealTimers());

function setUp(failing?: string) {
  const urls: URL[] = [];
  const fetch = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    urls.push(url);
    const table = url.pathname.split('/').pop()!;
    if (table === failing) {
      return new Response(
        JSON.stringify({ code: '57014', message: 'timeout' }),
        {
          status: 500,
        }
      );
    }
    const rows =
      table === 'dashboard_requests'
        ? requests
        : table === 'groups'
          ? groups
          : table === 'dashboard_people' && !url.searchParams.has('limit', '5')
            ? people
            : [];
    return new Response(JSON.stringify(rows), {
      headers: { 'content-range': `0-${rows.length}/${rows.length}` },
    });
  };
  const admin = {
    supabase: createClient('http://localhost', 'anon', { global: { fetch } }),
    churchId: 'church-1',
    serviceId: 'service-1',
  } as unknown as AdminContextValue;
  return { admin, urls };
}

it('counts every Overview number from three view reads, in scope', async () => {
  const { admin, urls } = setUp();
  expect(await fetchOverview(admin)).toEqual({
    totalPeople: 3,
    needsHelp: 2,
    pendingRequests: 2,
    needAttention: 1,
    groups: 3,
    groupsAtCapacity: 1,
    thisWeek: { newRequests: 2, resolved: 2, signUps: 1 },
    mostOpen: [],
  });

  const views = urls.filter((url) => url.pathname.includes('/dashboard_'));
  expect(views).toHaveLength(3);
  for (const url of views) {
    expect(url.searchParams.get('church_id')).toBe('eq.church-1');
    expect(url.searchParams.get('service_id')).toBe('eq.service-1');
  }
  const request = views.find((url) => url.pathname.endsWith('requests'))!;
  expect(request.searchParams.get('or')).toMatch(
    /^\(status\.eq\.pending,requested_at\.gte\.[^,]+,added_at\.gte\.[^,]+,archived_at\.gte\.[^,]+\)$/
  );
});

it("passes a timeout's code on, so the dashboard can retry it", async () => {
  const { admin } = setUp('dashboard_requests');
  await expect(fetchOverview(admin)).rejects.toMatchObject({ code: '57014' });
});
