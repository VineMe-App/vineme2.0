import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { groupService } from '../groups';
import { supabase } from '../supabase';

jest.mock('../supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

describe('GroupService.getFriendsInGroups', () => {
  const mockFrom = supabase.from as jest.MockedFunction<any>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('skips Supabase when groupIds is empty', async () => {
    const result = await groupService.getFriendsInGroups([], ['friend-1']);

    expect(result).toEqual({ data: {}, error: null });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('skips Supabase when friendIds is empty', async () => {
    const result = await groupService.getFriendsInGroups(['group-1'], []);

    expect(result).toEqual({ data: {}, error: null });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('skips Supabase when friendIds only contains currentUserId', async () => {
    const result = await groupService.getFriendsInGroups(
      ['group-1'],
      ['user-self'],
      'user-self'
    );

    expect(result).toEqual({ data: {}, error: null });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('fetches active friends across all groups in a single batched query and normalizes display names', async () => {
    const mockOrder = jest.fn<() => Promise<any>>().mockResolvedValue({
      data: [
        {
          group_id: 'group-1',
          user_id: 'friend-1',
          joined_at: '2026-01-01T10:00:00Z',
          user: {
            id: 'friend-1',
            first_name: 'Alice',
            last_name: 'Smith',
            avatar_url: 'https://example.com/a.png',
          },
        },
        {
          group_id: 'group-1',
          user_id: 'friend-2',
          joined_at: '2026-01-02T10:00:00Z',
          user: {
            id: 'friend-2',
            first_name: 'Bob',
            last_name: 'Jones',
            avatar_url: null,
          },
        },
        {
          group_id: 'group-2',
          user_id: 'friend-1',
          joined_at: '2026-01-03T10:00:00Z',
          user: {
            id: 'friend-1',
            first_name: 'Alice',
            last_name: 'Smith',
            avatar_url: 'https://example.com/a.png',
          },
        },
        // Row with missing user profile should be skipped
        {
          group_id: 'group-2',
          user_id: 'friend-3',
          joined_at: '2026-01-04T10:00:00Z',
          user: null,
        },
      ],
      error: null,
    });
    const mockEq = jest.fn().mockReturnValue({ order: mockOrder });
    const mockInUsers = jest.fn().mockReturnValue({ eq: mockEq });
    const mockInGroups = jest.fn().mockReturnValue({ in: mockInUsers });
    const mockSelect = jest.fn().mockReturnValue({ in: mockInGroups });
    mockFrom.mockReturnValue({ select: mockSelect });

    const result = await groupService.getFriendsInGroups(
      ['group-1', 'group-2', 'group-1'],
      ['friend-1', 'friend-2', 'user-self'],
      'user-self'
    );

    expect(result.error).toBeNull();
    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith('group_memberships');
    expect(mockInGroups).toHaveBeenCalledWith('group_id', [
      'group-1',
      'group-2',
    ]);
    expect(mockInUsers).toHaveBeenCalledWith('user_id', [
      'friend-1',
      'friend-2',
    ]);
    expect(mockEq).toHaveBeenCalledWith('status', 'active');
    expect(mockOrder).toHaveBeenCalledWith('joined_at');

    expect(result.data).toEqual({
      'group-1': [
        {
          id: 'friend-1',
          first_name: 'Alice',
          last_name: 'Smith',
          avatar_url: 'https://example.com/a.png',
          name: 'Alice Smith',
        },
        {
          id: 'friend-2',
          first_name: 'Bob',
          last_name: 'Jones',
          avatar_url: null,
          name: 'Bob Jones',
        },
      ],
      'group-2': [
        {
          id: 'friend-1',
          first_name: 'Alice',
          last_name: 'Smith',
          avatar_url: 'https://example.com/a.png',
          name: 'Alice Smith',
        },
      ],
    });
  });

  it('returns an Error when Supabase returns an error', async () => {
    const mockOrder = jest.fn<() => Promise<any>>().mockResolvedValue({
      data: null,
      error: { message: 'RLS error' },
    });
    const mockEq = jest.fn().mockReturnValue({ order: mockOrder });
    const mockInUsers = jest.fn().mockReturnValue({ eq: mockEq });
    const mockInGroups = jest.fn().mockReturnValue({ in: mockInUsers });
    const mockSelect = jest.fn().mockReturnValue({ in: mockInGroups });
    mockFrom.mockReturnValue({ select: mockSelect });

    const result = await groupService.getFriendsInGroups(
      ['group-1'],
      ['friend-1']
    );

    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect(result.error?.message).toBe('RLS error');
  });
});
