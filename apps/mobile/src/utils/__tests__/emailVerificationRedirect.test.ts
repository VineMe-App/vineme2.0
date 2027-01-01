import { describe, expect, it } from '@jest/globals';
import {
  resolvePostVerificationRoute,
  sanitizeMobileRedirectPath,
} from '../emailVerificationRedirect';

describe('sanitizeMobileRedirectPath', () => {
  it('accepts safe relative paths', () => {
    expect(sanitizeMobileRedirectPath('/profile/communication')).toBe(
      '/profile/communication'
    );
    expect(sanitizeMobileRedirectPath('/onboarding')).toBe('/onboarding');
    expect(sanitizeMobileRedirectPath('/(tabs)')).toBe('/(tabs)');
  });

  it('rejects external URLs, protocol-relative paths, and control characters', () => {
    expect(sanitizeMobileRedirectPath('https://evil.example/phish')).toBeNull();
    expect(sanitizeMobileRedirectPath('//evil.example/path')).toBeNull();
    expect(sanitizeMobileRedirectPath('/\\evil.example/path')).toBeNull();
    expect(sanitizeMobileRedirectPath('/bad\r\nheader')).toBeNull();
    expect(sanitizeMobileRedirectPath('profile/communication')).toBeNull();
    expect(sanitizeMobileRedirectPath(undefined)).toBeNull();
  });
});

describe('resolvePostVerificationRoute', () => {
  it('always routes users with incomplete onboarding to /(auth)/onboarding', () => {
    expect(
      resolvePostVerificationRoute({
        onboardingComplete: false,
        redirectPath: '/onboarding',
        email: 'new@example.com',
      })
    ).toBe('/(auth)/onboarding');

    expect(
      resolvePostVerificationRoute({
        onboardingComplete: false,
        redirectPath: '/profile/communication',
        email: 'new@example.com',
      })
    ).toBe('/(auth)/onboarding');
  });

  it('routes onboarded users with /profile/communication redirect to communication settings', () => {
    expect(
      resolvePostVerificationRoute({
        onboardingComplete: true,
        redirectPath: '/profile/communication',
        email: 'member@example.com',
      })
    ).toEqual({
      pathname: '/(tabs)/profile/communication',
      params: { email: 'member%40example.com' },
    });

    expect(
      resolvePostVerificationRoute({
        onboardingComplete: true,
        redirectPath: '/profile/communication',
      })
    ).toEqual({
      pathname: '/(tabs)/profile/communication',
    });
  });

  it('routes onboarded users with unsafe or other redirects safely to /(tabs)', () => {
    expect(
      resolvePostVerificationRoute({
        onboardingComplete: true,
        redirectPath: 'https://evil.example/steal',
      })
    ).toBe('/(tabs)');

    expect(
      resolvePostVerificationRoute({
        onboardingComplete: true,
        redirectPath: '/onboarding',
      })
    ).toBe('/(tabs)');

    expect(
      resolvePostVerificationRoute({
        onboardingComplete: true,
        redirectPath: '/',
      })
    ).toBe('/(tabs)');
  });
});
