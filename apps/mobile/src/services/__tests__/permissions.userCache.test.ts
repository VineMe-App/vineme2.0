import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PermissionService } from '../permissions';
import { authService } from '../auth';
import { supabase } from '../supabase';
import type { DatabaseUser } from '../../types/database';

jest.mock('../supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

describe('PermissionService.getCurrentUserWithCache in-flight deduplication', () => {
  const mockFrom = supabase.from as jest.MockedFunction<any>;

  const sampleUser: DatabaseUser = {
    id: 'user-123',
    first_name: 'Jane',
    last_name: 'Leader',
    name: 'Jane Leader',
    email: 'jane@example.com',
    roles: ['user', 'group_leader'],
    church_id: 'church-1',
    created_at: '2026-01-01T00:00:00Z',
  };

  beforeEach(() => {
    jest.restoreAllMocks();
    mockFrom.mockReset();
  });

  it('executes exactly 1 users query for concurrent cold-cache callers and returns the same user record', async () => {
    jest.spyOn(authService, 'getCurrentUser').mockResolvedValue({
      id: sampleUser.id,
      email: sampleUser.email,
    } as any);

    let resolveUserQuery!: (value: {
      data: DatabaseUser | null;
      error: null;
    }) => void;
    const singleMock = jest.fn(
      () =>
        new Promise<{ data: DatabaseUser | null; error: null }>((resolve) => {
          resolveUserQuery = resolve;
        })
    );

    mockFrom.mockImplementation((table: string) => {
      if (table === 'users') {
        const chain: any = {
          select: () => chain,
          eq: () => chain,
          single: singleMock,
        };
        return chain;
      }
      throw new Error(`Unexpected table query: ${table}`);
    });

    const permissionService = new PermissionService();
    const getCurrentUserWithCache = () =>
      (
        permissionService as unknown as {
          getCurrentUserWithCache: () => Promise<DatabaseUser | null>;
        }
      ).getCurrentUserWithCache();

    // Launch 5 concurrent cold-cache lookups
    const pendingCalls = [
      getCurrentUserWithCache(),
      getCurrentUserWithCache(),
      getCurrentUserWithCache(),
      getCurrentUserWithCache(),
      getCurrentUserWithCache(),
    ];

    // Wait a tick so all authService.getCurrentUser() promises resolve
    await Promise.resolve();
    await Promise.resolve();

    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith('users');
    expect(singleMock).toHaveBeenCalledTimes(1);

    resolveUserQuery({ data: sampleUser, error: null });

    const results = await Promise.all(pendingCalls);
    expect(results).toHaveLength(5);
    for (const user of results) {
      expect(user).toBe(sampleUser);
    }

    // Subsequent warm-cache call should not hit supabase again
    const cachedResult = await getCurrentUserWithCache();
    expect(cachedResult).toBe(sampleUser);
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });

  it('clears the in-flight promise on error so subsequent callers can retry', async () => {
    jest.spyOn(authService, 'getCurrentUser').mockResolvedValue({
      id: sampleUser.id,
      email: sampleUser.email,
    } as any);

    let attempt = 0;
    mockFrom.mockImplementation(() => {
      attempt += 1;
      const currentAttempt = attempt;
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        single: () =>
          currentAttempt === 1
            ? Promise.resolve({ data: null, error: { message: 'boom' } })
            : Promise.resolve({ data: sampleUser, error: null }),
      };
      return chain;
    });

    const permissionService = new PermissionService();
    const getCurrentUserWithCache = () =>
      (
        permissionService as unknown as {
          getCurrentUserWithCache: () => Promise<DatabaseUser | null>;
        }
      ).getCurrentUserWithCache();

    const firstBatch = await Promise.all([
      getCurrentUserWithCache(),
      getCurrentUserWithCache(),
    ]);
    expect(firstBatch).toEqual([null, null]);
    expect(mockFrom).toHaveBeenCalledTimes(1);

    // Retry after failed request settles
    const retryResult = await getCurrentUserWithCache();
    expect(retryResult).toBe(sampleUser);
    expect(mockFrom).toHaveBeenCalledTimes(2);
  });
});
