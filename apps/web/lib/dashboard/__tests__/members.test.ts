import { createClient } from '@supabase/supabase-js';
import { expect, it } from 'vitest';
import type { AdminContextValue } from '@/lib/dashboard/admin-context';
import {
  fetchMember,
  fetchMemberBio,
  fetchMembers,
  fetchOverview,
} from '@/lib/dashboard/queries';

const person = {
  person_id: 'p1',
  person_name: 'Mia Member',
  person_avatar_url: null,
  signed_up_at: '2026-03-01T10:00:00+00:00',
  is_new: false,
  newcomer: true,
  is_admin: false,
  is_leader: false,
  role: 'newcomer',
  outcome: 'connected',
  furthest_stage: 'connected',
  requests: 3,
  pending_requests: 1,
  needs_attention_requests: 0,
  needs_help: false,
};
const groups = ['Alpha', 'beta', 'Éclair'];

function setUp({
  hasGroupsColumn = true,
  bio = '  Hello there \n' as string | null,
  failing,
}: {
  hasGroupsColumn?: boolean;
  bio?: string | null;
  failing?: { table: string; code: string };
} = {}) {
  const urls: URL[] = [];
  const fetch = async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    urls.push(url);
    const table = tableOf(url);
    const withGroups = url.searchParams
      .get('select')!
      .includes('current_groups');
    const code =
      failing?.table === table
        ? failing.code
        : withGroups && !hasGroupsColumn
          ? '42703'
          : null;
    if (code) {
      return new Response(JSON.stringify({ code, message: 'failed' }), {
        status: 400,
      });
    }
    const rows =
      table === 'dashboard_people'
        ? [withGroups ? { ...person, current_groups: groups } : person]
        : table === 'users'
          ? [{ bio }]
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

const tableOf = (url: URL) => url.pathname.split('/').pop()!;

it('loads the Members table from dashboard_people only, in scope', async () => {
  const { admin, urls } = setUp();
  const [member] = await fetchMembers(admin);

  expect(member).toMatchObject({ id: 'p1', role: 'Newcomer', groups });
  expect(member).not.toHaveProperty('bio');
  expect(member).not.toHaveProperty('memberships');
  expect(urls.map(tableOf)).toEqual(['dashboard_people']);
  expect(urls[0].searchParams.get('church_id')).toBe('eq.church-1');
  expect(urls[0].searchParams.get('service_id')).toBe('eq.service-1');
});

it('still lists members, with groups unknown, before the migration has run', async () => {
  const { admin, urls } = setUp({ hasGroupsColumn: false });
  const [member] = await fetchMembers(admin);

  expect(member).toMatchObject({ id: 'p1', groups: null });
  expect(urls.map(tableOf)).toEqual(['dashboard_people', 'dashboard_people']);
});

it('passes any other error on without a second read', async () => {
  const { admin, urls } = setUp({
    failing: { table: 'dashboard_people', code: '57014' },
  });
  await expect(fetchMembers(admin)).rejects.toMatchObject({ code: '57014' });
  expect(urls).toHaveLength(1);
});

it('reads no bios or memberships for the Overview', async () => {
  const { admin, urls } = setUp();
  const { mostOpen } = await fetchOverview(admin);

  expect(mostOpen.map((member) => member.id)).toEqual(['p1']);
  expect(new Set(urls.map(tableOf))).toEqual(
    new Set(['dashboard_people', 'dashboard_requests', 'groups'])
  );
});

it('opens one person without their bio or groups', async () => {
  const { admin, urls } = setUp();
  expect(await fetchMember(admin, 'p1')).toMatchObject({
    name: 'Mia Member',
    groups: null,
  });
  expect(urls.map(tableOf)).toEqual(['dashboard_people']);
  expect(urls[0].searchParams.get('person_id')).toBe('eq.p1');
});

it("reads one person's bio, in the admin's church", async () => {
  const { admin, urls } = setUp();
  expect(await fetchMemberBio(admin, 'p1')).toBe('Hello there');
  expect(urls).toHaveLength(1);
  expect(Object.fromEntries(urls[0].searchParams)).toMatchObject({
    select: 'bio',
    id: 'eq.p1',
    church_id: 'eq.church-1',
  });
});

it("returns an empty bio when there isn't one, and passes errors on", async () => {
  expect(await fetchMemberBio(setUp({ bio: null }).admin, 'p1')).toBe('');
  const { admin } = setUp({ failing: { table: 'users', code: '57014' } });
  await expect(fetchMemberBio(admin, 'p1')).rejects.toMatchObject({
    code: '57014',
  });
});
