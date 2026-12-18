import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ReferralService } from '../referrals';
import { supabase } from '../supabase';

jest.mock('../supabase', () => ({
  supabase: {
    from: jest.fn(),
    functions: {
      invoke: jest.fn(),
    },
  },
}));

jest.mock('../notifications', () => ({
  triggerNewGroupReferralReceivedNotification: jest.fn(),
  triggerReferralAcceptedNotification: jest.fn(),
}));

describe('ReferralService Edge Function response handling', () => {
  const mockFrom = supabase.from as jest.MockedFunction<any>;
  const mockInvoke = supabase.functions.invoke as jest.MockedFunction<any>;
  // The client-side notifier no longer exists (leaders are notified server-side);
  // the mock stays so the test still proves nothing tries to call it.
  const mockNotifyLeaders = (
    jest.requireMock('../notifications') as {
      triggerNewGroupReferralReceivedNotification: jest.MockedFunction<any>;
    }
  ).triggerNewGroupReferralReceivedNotification;

  let service: ReferralService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReferralService();
  });

  it('createGeneralReferral succeeds when edge function returns ok + referralId without userId', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        ok: true,
        referralId: 'ref-general-1',
        referralCreated: true,
        membershipCreated: false,
      },
      error: null,
    });

    const result = await service.createGeneralReferral({
      email: 'friend@example.com',
      note: 'Would love to connect',
      referrerId: 'referrer-1',
    });

    expect(result).toEqual({
      success: true,
      referralId: 'ref-general-1',
      warnings: undefined,
    });
    expect(mockNotifyLeaders).not.toHaveBeenCalled();
  });

  it('createGeneralReferral fails when referralId is missing', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        ok: true,
        referralCreated: false,
        membershipCreated: false,
      },
      error: null,
    });

    const result = await service.createGeneralReferral({
      email: 'friend@example.com',
      note: 'Would love to connect',
      referrerId: 'referrer-1',
    });

    expect(result.success).toBe(false);
  });

  it('createGroupReferral succeeds without userId and does not send duplicate client-side leader notifications', async () => {
    const mockSingle = jest
      .fn<() => Promise<any>>()
      .mockResolvedValue({ data: { id: 'group-1' }, error: null });
    const mockEq = jest.fn().mockReturnValue({ single: mockSingle });
    const mockSelect = jest.fn().mockReturnValue({ eq: mockEq });
    mockFrom.mockReturnValue({ select: mockSelect });

    mockInvoke.mockResolvedValue({
      data: {
        ok: true,
        referralId: 'ref-group-1',
        referralCreated: true,
        membershipCreated: true,
      },
      error: null,
    });

    const result = await service.createGroupReferral({
      email: 'friend@example.com',
      note: 'Great fit for this group',
      referrerId: 'referrer-1',
      groupId: 'group-1',
    });

    expect(result).toEqual({
      success: true,
      referralId: 'ref-group-1',
      membershipCreated: true,
      warnings: undefined,
    });
    expect(mockNotifyLeaders).not.toHaveBeenCalled();
    // Only the initial verifyGroupExists query should hit supabase.from
    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith('groups');
  });

  it('createGroupReferral returns failure when edge function rejects with HTTP 403 error', async () => {
    const mockSingle = jest
      .fn<() => Promise<any>>()
      .mockResolvedValue({ data: { id: 'group-other-church' }, error: null });
    const mockEq = jest.fn().mockReturnValue({ single: mockSingle });
    const mockSelect = jest.fn().mockReturnValue({ eq: mockEq });
    mockFrom.mockReturnValue({ select: mockSelect });

    mockInvoke.mockResolvedValue({
      data: null,
      error: { message: 'Edge Function returned a non-2xx status code' },
    });

    const result = await service.createGroupReferral({
      email: 'friend@example.com',
      note: 'Cross church attempt',
      referrerId: 'referrer-1',
      groupId: 'group-other-church',
    });

    expect(result.success).toBe(false);
    expect(mockNotifyLeaders).not.toHaveBeenCalled();
  });
});
