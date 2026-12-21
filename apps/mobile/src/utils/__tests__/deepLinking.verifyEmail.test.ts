import { describe, expect, it, jest } from '@jest/globals';
import * as Linking from 'expo-linking';
import { handleDeepLink, parseDeepLink } from '../deepLinking';

jest.mock('expo-linking', () => ({
  createURL: jest.fn((p: string) => `vineme://${p}`),
  parse: jest.fn((url: string) => {
    const withoutHash = url.split('#')[0];
    const parsed = new URL(withoutHash);
    const queryParams: Record<string, string> = {};
    parsed.searchParams.forEach((v, k) => {
      queryParams[k] = v;
    });
    const path =
      parsed.protocol === 'vineme:'
        ? `${parsed.host}${parsed.pathname}`
        : parsed.pathname.replace(/^\//, '');
    return {
      path,
      queryParams,
    };
  }),
}));

describe('deepLinking verify-email support', () => {
  it('parses vineme://auth/verify-email with query params', () => {
    const parsed = parseDeepLink(
      'vineme://auth/verify-email?access_token=a1&refresh_token=r1&redirect=/profile/communication&email=test%40example.com'
    );

    expect(parsed).toEqual({
      type: 'auth',
      id: 'verify-email',
      params: {
        access_token: 'a1',
        refresh_token: 'r1',
        redirect: '/profile/communication',
        email: 'test@example.com',
      },
    });
  });

  it('parses HTTPS /auth/verify-email and legacy /verify-email App Links including hash tokens', () => {
    const authLink = parseDeepLink(
      'https://vineme.app/auth/verify-email?redirect=/onboarding#access_token=a2&refresh_token=r2'
    );
    expect(authLink).toEqual({
      type: 'auth',
      id: 'verify-email',
      params: {
        redirect: '/onboarding',
        access_token: 'a2',
        refresh_token: 'r2',
      },
    });

    const legacyLink = parseDeepLink(
      'https://vineme.app/verify-email?redirect=/profile/communication#access_token=a3&refresh_token=r3'
    );
    expect(legacyLink).toEqual({
      type: 'auth',
      id: 'verify-email',
      params: {
        redirect: '/profile/communication',
        access_token: 'a3',
        refresh_token: 'r3',
      },
    });
  });

  it('navigates to /(auth)/verify-email with merged params via handleDeepLink', () => {
    const router = { push: jest.fn() };
    const handled = handleDeepLink(
      'https://vineme.app/verify-email?redirect=/profile/communication#access_token=a4&refresh_token=r4',
      router
    );

    expect(handled).toBe(true);
    expect(router.push).toHaveBeenCalledTimes(1);
    const route = router.push.mock.calls[0][0] as string;
    expect(route).toContain('/(auth)/verify-email?');
    expect(route).toContain('redirect=%2Fprofile%2Fcommunication');
    expect(route).toContain('access_token=a4');
    expect(route).toContain('refresh_token=r4');
    expect(Linking.parse).toHaveBeenCalled();
  });
});
