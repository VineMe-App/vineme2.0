import fs from 'fs';
import path from 'path';
import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  groupKeys,
  useFriendsInGroups,
  useJoinGroup,
  useLeaveGroup,
} from '../useGroups';
import { groupService } from '../../services/groups';
import { supabase } from '../../services/supabase';
import { deriveGroupCardData } from '../../utils/groupCardData';
import type {
  GroupMembershipWithUser,
  GroupWithDetails,
} from '../../types/database';

jest.mock('../../services/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

const createWrapper = (queryClient: QueryClient) => {
  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return Wrapper;
};

describe('Per-card query regression guards', () => {
  const readSource = (relativePath: string) =>
    fs.readFileSync(path.resolve(__dirname, '../..', relativePath), 'utf8');

  it('Groups tab GroupItemWithMembership does not invoke per-card Supabase hooks', () => {
    const source = readSource('app/(tabs)/groups.tsx');
    const cardStart = source.indexOf('const GroupItemWithMembership');
    expect(cardStart).toBeGreaterThan(-1);
    const cardSection = source.slice(
      cardStart,
      source.indexOf('const styles =', cardStart)
    );

    expect(cardSection).not.toMatch(/\buseGroupMembership\s*\(/);
    expect(cardSection).not.toMatch(/\buseGroupMembers\s*\(/);
    expect(cardSection).not.toMatch(/\buseGroupLeaders\s*\(/);
    expect(cardSection).not.toMatch(/\buseFriendsInGroup\s*\(/);
    expect(cardSection).toMatch(/\bderiveGroupCardData\s*\(/);
  });

  it('GroupsMapView GroupCardWithData does not invoke per-card Supabase hooks', () => {
    const source = readSource('components/groups/GroupsMapView.tsx');
    const cardStart = source.indexOf('const GroupCardWithData');
    expect(cardStart).toBeGreaterThan(-1);
    const cardSection = source.slice(
      cardStart,
      source.indexOf('export const GroupsMapView', cardStart)
    );

    expect(cardSection).not.toMatch(/\buseGroupMembership\s*\(/);
    expect(cardSection).not.toMatch(/\buseGroupMembers\s*\(/);
    expect(cardSection).not.toMatch(/\buseGroupLeaders\s*\(/);
    expect(cardSection).not.toMatch(/\buseFriendsInGroup\s*\(/);
    expect(cardSection).toMatch(/\bderiveGroupCardData\s*\(/);
  });

  it('Home tab GroupCardWithFriends does not invoke useGroupMembers per card', () => {
    const source = readSource('app/(tabs)/index.tsx');
    const cardStart = source.indexOf('const GroupCardWithFriends');
    expect(cardStart).toBeGreaterThan(-1);
    const cardSection = source.slice(
      cardStart,
      source.indexOf('export default function HomeScreen', cardStart)
    );

    expect(cardSection).not.toMatch(/\buseGroupMembers\s*\(/);
    expect(cardSection).not.toMatch(/\buseGroupMembership\s*\(/);
    expect(cardSection).not.toMatch(/\buseGroupLeaders\s*\(/);
    expect(cardSection).not.toMatch(/\buseFriendsInGroup\s*\(/);
    expect(source).toMatch(/\buseFriendsInGroups\s*\(/);
  });
});

describe('useFriendsInGroups hook', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('does not issue any query when user has 0 friends or 0 home groups', async () => {
    const spy = jest.spyOn(groupService, 'getFriendsInGroups');
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { rerender } = renderHook(
      ({ groupIds, friendIds }: { groupIds: string[]; friendIds: string[] }) =>
        useFriendsInGroups(groupIds, friendIds, 'user-self'),
      {
        initialProps: { groupIds: ['g1', 'g2'], friendIds: [] },
        wrapper: createWrapper(queryClient),
      }
    );

    expect(spy).not.toHaveBeenCalled();

    rerender({ groupIds: [], friendIds: ['f1', 'f2'] });
    expect(spy).not.toHaveBeenCalled();
  });

  it('issues exactly 1 batched query when groups and friends are present', async () => {
    const spy = jest
      .spyOn(groupService, 'getFriendsInGroups')
      .mockResolvedValue({
        data: {
          g1: [
            {
              id: 'f1',
              first_name: 'Alice',
              last_name: 'Smith',
              name: 'Alice Smith',
              roles: ['user'],
              created_at: '2026-01-01T00:00:00Z',
            },
          ],
        },
        error: null,
      });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { result } = renderHook(
      () => useFriendsInGroups(['g1', 'g2'], ['f1', 'f2'], 'user-self'),
      { wrapper: createWrapper(queryClient) }
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(result.current.data?.g1).toHaveLength(1);
  });
});

describe('Group list cache invalidations on join/leave', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('useJoinGroup invalidates church, friend, and allApproved group list caches', async () => {
    jest.spyOn(groupService, 'joinGroup').mockResolvedValue({
      data: {
        id: 'm1',
        group_id: 'g1',
        user_id: 'u1',
        role: 'member',
        status: 'active',
        joined_at: '2026-01-01T00:00:00Z',
      },
      error: null,
    });

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useJoinGroup(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ groupId: 'g1', userId: 'u1' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [...groupKeys.all, 'byChurch'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [...groupKeys.all, 'friends'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: groupKeys.allApproved,
    });
  });

  it('useLeaveGroup invalidates church, friend, and allApproved group list caches', async () => {
    jest.spyOn(groupService, 'leaveGroup').mockResolvedValue({
      data: true,
      error: null,
    });

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useLeaveGroup(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({ groupId: 'g1', userId: 'u1' });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [...groupKeys.all, 'byChurch'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [...groupKeys.all, 'friends'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: groupKeys.allApproved,
    });
  });
});

describe('Instrumented 30-group query-count benchmark (before vs after)', () => {
  const mockFrom = supabase.from as jest.MockedFunction<any>;

  const buildGroupsDataset = (count: number): GroupWithDetails[] =>
    Array.from({ length: count }, (_, idx) => {
      const groupId = `group-${idx + 1}`;
      const isMember = idx % 2 === 0;
      const memberships: GroupMembershipWithUser[] = [
        {
          id: `m-leader-${idx}`,
          group_id: groupId,
          user_id: `leader-${idx}`,
          role: 'leader',
          status: 'active',
          joined_at: '2026-01-01T10:00:00Z',
          user: {
            id: `leader-${idx}`,
            first_name: 'Leader',
            last_name: `${idx + 1}`,
            name: `Leader ${idx + 1}`,
            roles: ['user'],
            created_at: '2026-01-01T00:00:00Z',
          },
        },
        {
          id: `m-friend-${idx}`,
          group_id: groupId,
          user_id: 'friend-1',
          role: 'member',
          status: 'active',
          joined_at: '2026-01-02T10:00:00Z',
          user: {
            id: 'friend-1',
            first_name: 'Alice',
            last_name: 'Friend',
            name: 'Alice Friend',
            roles: ['user'],
            created_at: '2026-01-01T00:00:00Z',
          },
        },
      ];

      if (isMember) {
        memberships.push({
          id: `m-self-${idx}`,
          group_id: groupId,
          user_id: 'user-self',
          role: 'member',
          status: 'active',
          joined_at: '2026-01-03T10:00:00Z',
          user: {
            id: 'user-self',
            first_name: 'Current',
            last_name: 'User',
            name: 'Current User',
            roles: ['user'],
            created_at: '2026-01-01T00:00:00Z',
          },
        });
      }

      return {
        id: groupId,
        title: `Group ${idx + 1}`,
        description: 'Weekly study',
        meeting_day: 'Wednesday',
        meeting_time: '19:00',
        location: {},
        service_id: 'service-1',
        church_id: 'church-1',
        status: 'approved',
        at_capacity: false,
        created_at: '2026-01-01T00:00:00Z',
        memberships,
      };
    });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('measures drop from 120-150 to 0 per-card queries on Groups and from 30 to 0/1 on Home for 30 groups', async () => {
    const GROUP_COUNT = 30;
    const groups = buildGroupsDataset(GROUP_COUNT);
    const friendIds = ['friend-1', 'friend-2'];
    const friendIdSet = new Set(friendIds);

    let queryCount = 0;

    // Chainable mock for Supabase query builder
    mockFrom.mockImplementation((table: string) => {
      queryCount += 1;
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        single: () =>
          Promise.resolve({
            data: { id: 'm-self', role: 'member', status: 'active' },
            error: null,
          }),
        order: () =>
          Promise.resolve({
            data:
              table === 'group_memberships'
                ? [
                    {
                      group_id: 'group-1',
                      user_id: 'friend-1',
                      role: 'leader',
                      status: 'active',
                      joined_at: '2026-01-01T10:00:00Z',
                      user: {
                        id: 'friend-1',
                        first_name: 'Alice',
                        last_name: 'Friend',
                      },
                    },
                  ]
                : [],
            error: null,
          }),
        then: (resolve: any) =>
          resolve({
            data: table === 'friendships' ? [{ friend_id: 'friend-1' }] : [],
            error: null,
          }),
      };
      return chain;
    });

    // BEFORE (Groups tab): per-card calls for 30 groups
    // Each card called isGroupMember (1) + getGroupLeaders (1) + getFriendsInGroup (2) + getGroupMembers (1 if member)
    queryCount = 0;
    for (const group of groups) {
      const membership = await groupService.isGroupMember(
        group.id,
        'user-self'
      );
      await groupService.getGroupLeaders(group.id);
      await groupService.getFriendsInGroup(group.id, 'user-self');
      if (membership.data?.membership?.role) {
        await groupService.getGroupMembers(group.id);
      }
    }
    const beforeGroupsPerCardQueries = queryCount;
    expect(beforeGroupsPerCardQueries).toBeGreaterThanOrEqual(120);
    expect(beforeGroupsPerCardQueries).toBeLessThanOrEqual(150);

    // AFTER (Groups tab): local derivation from embedded memberships
    queryCount = 0;
    const derivedCards = groups.map((group) =>
      deriveGroupCardData({
        memberships: group.memberships,
        currentUserId: 'user-self',
        friendIds: friendIdSet,
      })
    );
    const afterGroupsPerCardQueries = queryCount;
    expect(afterGroupsPerCardQueries).toBe(0);
    expect(derivedCards).toHaveLength(GROUP_COUNT);
    expect(derivedCards[0].leaders).toHaveLength(1);
    expect(derivedCards[0].friendsCount).toBe(1);

    // BEFORE (Home tab): 1 getGroupMembers query per card for 30 cards
    queryCount = 0;
    for (const group of groups) {
      await groupService.getGroupMembers(group.id);
    }
    const beforeHomeQueries = queryCount;
    expect(beforeHomeQueries).toBe(GROUP_COUNT);

    // AFTER (Home tab): 0 queries when user has no friends
    queryCount = 0;
    await groupService.getFriendsInGroups(
      groups.map((g) => g.id),
      [],
      'user-self'
    );
    const afterHomeQueriesNoFriends = queryCount;
    expect(afterHomeQueriesNoFriends).toBe(0);

    // AFTER (Home tab): 1 batched query when user has friends
    queryCount = 0;
    await groupService.getFriendsInGroups(
      groups.map((g) => g.id),
      friendIds,
      'user-self'
    );
    const afterHomeQueriesWithFriends = queryCount;
    expect(afterHomeQueriesWithFriends).toBe(1);
  });
});
