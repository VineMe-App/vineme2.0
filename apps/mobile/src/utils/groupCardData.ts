import type { GroupMembershipWithUser, User } from '../types/database';
import { getFullName } from './name';

export type GroupMembershipRole = 'member' | 'leader' | 'admin' | null;

export interface DerivedGroupCardData {
  membershipStatus: GroupMembershipRole;
  leaders: User[];
  friendsInGroup: User[];
  friendsCount: number;
}

export interface DeriveGroupCardDataParams {
  memberships?: GroupMembershipWithUser[] | null;
  currentUserId?: string | null;
  friendIds?: ReadonlySet<string> | readonly string[] | null;
  maxFriends?: number;
  maxLeaders?: number;
}

export const normalizeUserDisplayName = <
  T extends { first_name?: string | null; last_name?: string | null },
>(
  user: (T & { name?: string | null }) | null | undefined
): (T & { name: string }) | null | undefined =>
  user
    ? {
        ...user,
        name: getFullName(user),
      }
    : user;

const compareJoinedAtAsc = (a?: string | null, b?: string | null): number => {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;

  const timeA = Date.parse(a);
  const timeB = Date.parse(b);
  if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
    return timeA - timeB;
  }

  return a.localeCompare(b);
};

const toFriendIdSet = (
  friendIds?: ReadonlySet<string> | readonly string[] | null
): ReadonlySet<string> => {
  if (!friendIds) return new Set();
  if (friendIds instanceof Set) return friendIds;
  return new Set(friendIds);
};

/**
 * Derive card-level membership status, active leaders, and active friends
 * in memory from a group's embedded memberships array.
 */
export const deriveGroupCardData = ({
  memberships,
  currentUserId,
  friendIds,
  maxFriends = 3,
  maxLeaders,
}: DeriveGroupCardDataParams): DerivedGroupCardData => {
  const activeMemberships = (memberships || []).filter(
    (membership) => membership && membership.status === 'active'
  );

  let membershipStatus: GroupMembershipRole = null;
  if (currentUserId) {
    const ownMembership = activeMemberships.find(
      (membership) =>
        membership.user_id === currentUserId ||
        membership.user?.id === currentUserId
    );
    membershipStatus = ownMembership?.role || null;
  }

  const orderedActiveMemberships = [...activeMemberships].sort((a, b) =>
    compareJoinedAtAsc(a.joined_at, b.joined_at)
  );

  const seenLeaderIds = new Set<string>();
  const allLeaders: User[] = [];
  for (const membership of orderedActiveMemberships) {
    if (membership.role !== 'leader') continue;
    const user = normalizeUserDisplayName(membership.user);
    if (!user?.id || seenLeaderIds.has(user.id)) continue;
    seenLeaderIds.add(user.id);
    allLeaders.push(user as User);
  }

  const leaders =
    typeof maxLeaders === 'number'
      ? allLeaders.slice(0, maxLeaders)
      : allLeaders;

  const friendIdSet = toFriendIdSet(friendIds);
  const allFriends: User[] = [];

  if (currentUserId && friendIdSet.size > 0) {
    const seenFriendIds = new Set<string>();
    for (const membership of orderedActiveMemberships) {
      const user = normalizeUserDisplayName(membership.user);
      if (
        !user?.id ||
        user.id === currentUserId ||
        !friendIdSet.has(user.id) ||
        seenFriendIds.has(user.id)
      ) {
        continue;
      }
      seenFriendIds.add(user.id);
      allFriends.push(user as User);
    }
  }

  return {
    membershipStatus,
    leaders,
    friendsInGroup: allFriends.slice(0, maxFriends),
    friendsCount: allFriends.length,
  };
};
