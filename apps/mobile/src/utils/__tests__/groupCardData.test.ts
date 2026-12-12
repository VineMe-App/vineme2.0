import { describe, expect, it } from '@jest/globals';
import {
  deriveGroupCardData,
  normalizeUserDisplayName,
} from '../groupCardData';
import type { GroupMembershipWithUser, User } from '../../types/database';

const makeUser = (
  id: string,
  firstName: string,
  lastName: string,
  extra?: Partial<User>
): User => ({
  id,
  first_name: firstName,
  last_name: lastName,
  avatar_url: `https://example.com/${id}.png`,
  roles: ['user'],
  created_at: '2026-01-01T00:00:00Z',
  ...extra,
});

const makeMembership = (
  overrides: Partial<GroupMembershipWithUser> & {
    id: string;
    user_id: string;
  }
): GroupMembershipWithUser => ({
  group_id: 'group-1',
  role: 'member',
  status: 'active',
  joined_at: '2026-01-01T10:00:00Z',
  ...overrides,
});

describe('normalizeUserDisplayName', () => {
  it('computes full display name from first_name and last_name', () => {
    const user = normalizeUserDisplayName({
      id: 'u1',
      first_name: 'Hannah',
      last_name: 'Grace',
    });
    expect(user?.name).toBe('Hannah Grace');
  });

  it('returns nullish input unchanged', () => {
    expect(normalizeUserDisplayName(null)).toBeNull();
    expect(normalizeUserDisplayName(undefined)).toBeUndefined();
  });
});

describe('deriveGroupCardData', () => {
  it('derives membershipStatus only from active memberships of the current user', () => {
    const memberships: GroupMembershipWithUser[] = [
      makeMembership({
        id: 'm1',
        user_id: 'user-self',
        role: 'leader',
        status: 'inactive',
        user: makeUser('user-self', 'Self', 'User'),
      }),
      makeMembership({
        id: 'm2',
        user_id: 'user-other',
        role: 'member',
        status: 'active',
        user: makeUser('user-other', 'Other', 'User'),
      }),
    ];

    expect(
      deriveGroupCardData({
        memberships,
        currentUserId: 'user-self',
        friendIds: new Set(),
      }).membershipStatus
    ).toBeNull();

    const withActiveSelf = [
      ...memberships,
      makeMembership({
        id: 'm3',
        user_id: 'user-self',
        role: 'member',
        status: 'active',
        user: makeUser('user-self', 'Self', 'User'),
      }),
    ];

    expect(
      deriveGroupCardData({
        memberships: withActiveSelf,
        currentUserId: 'user-self',
        friendIds: new Set(),
      }).membershipStatus
    ).toBe('member');
  });

  it('derives active leaders with role === "leader" ordered by joined_at ascending (nulls last)', () => {
    const memberships: GroupMembershipWithUser[] = [
      makeMembership({
        id: 'm-admin',
        user_id: 'u-admin',
        role: 'admin',
        status: 'active',
        joined_at: '2026-01-01T08:00:00Z',
        user: makeUser('u-admin', 'Admin', 'Person'),
      }),
      makeMembership({
        id: 'm-leader-null',
        user_id: 'u-leader-null',
        role: 'leader',
        status: 'active',
        joined_at: null,
        user: makeUser('u-leader-null', 'Null', 'Date'),
      }),
      makeMembership({
        id: 'm-leader-late',
        user_id: 'u-leader-late',
        role: 'leader',
        status: 'active',
        joined_at: '2026-02-01T10:00:00Z',
        user: makeUser('u-leader-late', 'Late', 'Leader'),
      }),
      makeMembership({
        id: 'm-leader-inactive',
        user_id: 'u-leader-inactive',
        role: 'leader',
        status: 'inactive',
        joined_at: '2025-12-01T10:00:00Z',
        user: makeUser('u-leader-inactive', 'Inactive', 'Leader'),
      }),
      makeMembership({
        id: 'm-leader-early',
        user_id: 'u-leader-early',
        role: 'leader',
        status: 'active',
        joined_at: '2026-01-05T10:00:00Z',
        user: makeUser('u-leader-early', 'Early', 'Leader'),
      }),
    ];

    const result = deriveGroupCardData({
      memberships,
      currentUserId: 'user-self',
      friendIds: new Set(),
    });

    expect(result.leaders.map((l) => l.id)).toEqual([
      'u-leader-early',
      'u-leader-late',
      'u-leader-null',
    ]);
    expect(result.leaders[0].name).toBe('Early Leader');

    const capped = deriveGroupCardData({
      memberships,
      currentUserId: 'user-self',
      friendIds: new Set(),
      maxLeaders: 2,
    });
    expect(capped.leaders.map((l) => l.id)).toEqual([
      'u-leader-early',
      'u-leader-late',
    ]);
  });

  it('derives active friends excluding currentUserId, capping friendsInGroup at 3 while keeping full friendsCount', () => {
    const memberships: GroupMembershipWithUser[] = [
      makeMembership({
        id: 'm-self',
        user_id: 'user-self',
        role: 'member',
        status: 'active',
        joined_at: '2026-01-01T00:00:00Z',
        user: makeUser('user-self', 'Current', 'User'),
      }),
      makeMembership({
        id: 'm-f4',
        user_id: 'f4',
        role: 'member',
        status: 'active',
        joined_at: '2026-01-04T00:00:00Z',
        user: makeUser('f4', 'Friend', 'Four'),
      }),
      makeMembership({
        id: 'm-f1',
        user_id: 'f1',
        role: 'leader',
        status: 'active',
        joined_at: '2026-01-01T00:00:00Z',
        user: makeUser('f1', 'Friend', 'One'),
      }),
      makeMembership({
        id: 'm-f-pending',
        user_id: 'f-pending',
        role: 'member',
        status: 'pending',
        joined_at: '2026-01-01T00:00:00Z',
        user: makeUser('f-pending', 'Pending', 'Friend'),
      }),
      makeMembership({
        id: 'm-f2',
        user_id: 'f2',
        role: 'member',
        status: 'active',
        joined_at: '2026-01-02T00:00:00Z',
        user: makeUser('f2', 'Friend', 'Two'),
      }),
      makeMembership({
        id: 'm-f3',
        user_id: 'f3',
        role: 'member',
        status: 'active',
        joined_at: '2026-01-03T00:00:00Z',
        user: makeUser('f3', 'Friend', 'Three'),
      }),
      makeMembership({
        id: 'm-non-friend',
        user_id: 'stranger',
        role: 'member',
        status: 'active',
        joined_at: '2026-01-01T00:00:00Z',
        user: makeUser('stranger', 'Not', 'Friend'),
      }),
    ];

    // Even if currentUserId is mistakenly included in friendIds, it must be excluded
    const friendIds = new Set([
      'user-self',
      'f1',
      'f2',
      'f3',
      'f4',
      'f-pending',
    ]);

    const result = deriveGroupCardData({
      memberships,
      currentUserId: 'user-self',
      friendIds,
    });

    expect(result.membershipStatus).toBe('member');
    expect(result.friendsCount).toBe(4);
    expect(result.friendsInGroup.map((f) => f.id)).toEqual(['f1', 'f2', 'f3']);
    expect(result.friendsInGroup.map((f) => f.name)).toEqual([
      'Friend One',
      'Friend Two',
      'Friend Three',
    ]);
  });

  it('handles friend groups outside the user church where only active leaders and active friends are visible', () => {
    const outsideChurchMemberships: GroupMembershipWithUser[] = [
      makeMembership({
        id: 'm-outside-leader',
        group_id: 'outside-group',
        user_id: 'outside-leader',
        role: 'leader',
        status: 'active',
        joined_at: '2026-01-01T09:00:00Z',
        user: makeUser('outside-leader', 'Outside', 'Leader'),
      }),
      makeMembership({
        id: 'm-outside-friend',
        group_id: 'outside-group',
        user_id: 'friend-a',
        role: 'member',
        status: 'active',
        joined_at: '2026-01-02T09:00:00Z',
        user: makeUser('friend-a', 'Alice', 'Friend'),
      }),
    ];

    const result = deriveGroupCardData({
      memberships: outsideChurchMemberships,
      currentUserId: 'user-self',
      friendIds: new Set(['friend-a']),
    });

    expect(result.membershipStatus).toBeNull();
    expect(result.leaders.map((l) => l.name)).toEqual(['Outside Leader']);
    expect(result.friendsCount).toBe(1);
    expect(result.friendsInGroup.map((f) => f.name)).toEqual(['Alice Friend']);
  });

  it('returns empty defaults when memberships are missing or user has no friends', () => {
    const result = deriveGroupCardData({
      memberships: undefined,
      currentUserId: undefined,
      friendIds: undefined,
    });

    expect(result).toEqual({
      membershipStatus: null,
      leaders: [],
      friendsInGroup: [],
      friendsCount: 0,
    });
  });
});
