import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { friendshipService } from '../friendships';
import { supabase } from '../supabase';

jest.mock('../supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

describe('FriendshipService.getFriendshipStatuses', () => {
  const mockFrom = supabase.from as jest.MockedFunction<any>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('skips Supabase when friendIds is empty', async () => {
    const result = await friendshipService.getFriendshipStatuses('user-1', []);

    expect(result).toEqual({ data: {}, error: null });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('skips Supabase when friendIds only contains current userId or empty values', async () => {
    const result = await friendshipService.getFriendshipStatuses('user-1', [
      'user-1',
      '',
    ]);

    expect(result).toEqual({ data: {}, error: null });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('fetches bidirectional friendship statuses in one query and maps by other user ID', async () => {
    const mockOr = jest.fn<() => Promise<any>>().mockResolvedValue({
      data: [
        {
          id: 'f-accepted',
          user_id: 'user-1',
          friend_id: 'target-accepted',
          status: 'accepted',
        },
        {
          id: 'f-out-pending',
          user_id: 'user-1',
          friend_id: 'target-out-pending',
          status: 'pending',
        },
        {
          id: 'f-in-pending',
          user_id: 'target-in-pending',
          friend_id: 'user-1',
          status: 'pending',
        },
        {
          id: 'f-out-rejected',
          user_id: 'user-1',
          friend_id: 'target-out-rejected',
          status: 'rejected',
        },
        {
          id: 'f-in-rejected',
          user_id: 'target-in-rejected',
          friend_id: 'user-1',
          status: 'rejected',
        },
      ],
      error: null,
    });
    const mockSelect = jest.fn().mockReturnValue({ or: mockOr });
    mockFrom.mockReturnValue({ select: mockSelect });

    const result = await friendshipService.getFriendshipStatuses('user-1', [
      'target-accepted',
      'target-out-pending',
      'target-in-pending',
      'target-out-rejected',
      'target-in-rejected',
      'target-none',
      'target-accepted', // duplicate
      'user-1', // self should be excluded
    ]);

    expect(result.error).toBeNull();
    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith('friendships');
    expect(mockSelect).toHaveBeenCalledWith('id, user_id, friend_id, status');

    const expectedIds =
      'target-accepted,target-out-pending,target-in-pending,target-out-rejected,target-in-rejected,target-none';
    expect(mockOr).toHaveBeenCalledWith(
      `and(user_id.eq.user-1,friend_id.in.(${expectedIds})),and(friend_id.eq.user-1,user_id.in.(${expectedIds}))`
    );

    expect(result.data).toEqual({
      'target-accepted': {
        status: 'accepted',
        direction: 'outgoing',
        friendshipId: 'f-accepted',
        userId: 'user-1',
        friendId: 'target-accepted',
      },
      'target-out-pending': {
        status: 'pending',
        direction: 'outgoing',
        friendshipId: 'f-out-pending',
        userId: 'user-1',
        friendId: 'target-out-pending',
      },
      'target-in-pending': {
        status: 'pending',
        direction: 'incoming',
        friendshipId: 'f-in-pending',
        userId: 'target-in-pending',
        friendId: 'user-1',
      },
      'target-out-rejected': {
        status: 'rejected',
        direction: 'outgoing',
        friendshipId: 'f-out-rejected',
        userId: 'user-1',
        friendId: 'target-out-rejected',
      },
      'target-in-rejected': {
        status: 'rejected',
        direction: 'incoming',
        friendshipId: 'f-in-rejected',
        userId: 'target-in-rejected',
        friendId: 'user-1',
      },
    });
    expect(result.data?.['target-none']).toBeUndefined();
  });

  it('returns an Error when Supabase returns an error', async () => {
    const mockOr = jest.fn<() => Promise<any>>().mockResolvedValue({
      data: null,
      error: { message: 'Database error' },
    });
    const mockSelect = jest.fn().mockReturnValue({ or: mockOr });
    mockFrom.mockReturnValue({ select: mockSelect });

    const result = await friendshipService.getFriendshipStatuses('user-1', [
      'target-1',
    ]);

    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect(result.error?.message).toBe('Database error');
  });
});
