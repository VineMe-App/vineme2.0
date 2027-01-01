import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Member } from '@/lib/dashboard/types';

const queries = vi.hoisted(() => ({
  fetchContactPhone: vi.fn(),
  fetchMember: vi.fn(),
  fetchMemberBio: vi.fn(),
  fetchMemberHistory: vi.fn(),
}));
const admin = vi.hoisted(() => ({ churchId: 'church-1' }));

vi.mock('@/lib/dashboard/admin-context', () => ({ useAdmin: () => admin }));
vi.mock('@/lib/dashboard/queries', () => queries);
vi.mock('@/components/dashboard/FollowUpReview', () => ({
  FollowUpReview: () => null,
}));

import { MemberSheet } from '@/components/dashboard/MemberSheet';

const member = (id: string, name: string): Member => ({
  id,
  name,
  avatarUrl: null,
  role: 'Newcomer',
  status: 'No requests',
  outcome: 'no_requests',
  furthestStage: 'no_requests',
  requestCount: 0,
  pendingRequests: 0,
  needsAttentionCount: 0,
  needsHelp: false,
  groups: [],
  joined: 'Mar 2026',
  joinedOn: '1 March 2026',
  joinedAt: '2026-03-01T10:00:00Z',
  isNewcomer: true,
  isNew: false,
});
const mia = member('p1', 'Mia Member');
const pat = member('p2', 'Pat Pending');

let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.resetAllMocks();
  queries.fetchContactPhone.mockResolvedValue('');
  queries.fetchMemberHistory.mockResolvedValue({ requests: [], notes: [] });
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const show = (person: Member | null) =>
  act(async () =>
    root.render(
      <MemberSheet
        member={person}
        open={Boolean(person)}
        onOpenChange={() => {}}
      />
    )
  );
const about = () =>
  document.querySelector('[aria-labelledby="member-about"] p')?.textContent;

it('reads nothing until the drawer opens, then only that person', async () => {
  queries.fetchMemberBio.mockResolvedValue('Loves hiking');
  await show(null);
  expect(queries.fetchMemberBio).not.toHaveBeenCalled();
  expect(queries.fetchMemberHistory).not.toHaveBeenCalled();

  await show(mia);
  expect(queries.fetchMemberBio.mock.calls).toEqual([[admin, 'p1']]);
  expect(queries.fetchMemberHistory.mock.calls).toEqual([[admin, 'p1']]);
  expect(about()).toBe('Loves hiking');
});

it('says when the bio is loading, missing or could not be loaded', async () => {
  let resolve!: (bio: string) => void;
  queries.fetchMemberBio.mockReturnValueOnce(
    new Promise<string>((done) => (resolve = done))
  );
  await show(mia);
  expect(about()).toBe('Looking up their bio...');
  await act(async () => resolve(''));
  expect(about()).toBe('They have not added a bio yet.');

  queries.fetchMemberBio.mockRejectedValueOnce(new Error('offline'));
  await show(pat);
  expect(about()).toBe('We could not look up their bio.');
});

it("never shows one person's bio in another person's drawer", async () => {
  let resolveMia!: (bio: string) => void;
  queries.fetchMemberBio
    .mockReturnValueOnce(new Promise<string>((done) => (resolveMia = done)))
    .mockResolvedValueOnce("Pat's bio");
  await show(mia);
  await show(pat);
  await act(async () => resolveMia("Mia's bio"));
  expect(about()).toBe("Pat's bio");
});
