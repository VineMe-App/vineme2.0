const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f]/;

/**
 * Sanitizes a redirect path parameter from a deep link or verification URL.
 * Allows only safe relative paths starting with `/` and rejects external URLs,
 * protocol-relative paths, backslashes, and control characters.
 */
export function sanitizeMobileRedirectPath(
  value: string | null | undefined
): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    trimmed.includes('://') ||
    CONTROL_CHAR_REGEX.test(trimmed)
  ) {
    return null;
  }

  return trimmed;
}

export type PostVerificationTarget =
  | '/(auth)/onboarding'
  | '/(tabs)'
  | {
      pathname: '/(tabs)/profile/communication';
      params?: { email: string };
    };

export interface ResolvePostVerificationRouteInput {
  onboardingComplete: boolean;
  redirectPath?: string | null;
  email?: string | null;
}

/**
 * Resolves the post-verification navigation target based on onboarding status
 * and a sanitized `redirectPath`.
 *
 * - Users who have not completed onboarding always land on `/(auth)/onboarding`.
 * - Completed users targeting `/profile/communication` land on
 *   `/(tabs)/profile/communication` (passing `email` if provided).
 * - All other completed users (including invalid or untrusted redirects) land
 *   safely on `/(tabs)`.
 */
export function resolvePostVerificationRoute({
  onboardingComplete,
  redirectPath,
  email,
}: ResolvePostVerificationRouteInput): PostVerificationTarget {
  if (!onboardingComplete) {
    return '/(auth)/onboarding';
  }

  const safeRedirect = sanitizeMobileRedirectPath(redirectPath);

  if (
    safeRedirect === '/profile/communication' ||
    safeRedirect === '/(tabs)/profile/communication'
  ) {
    return email
      ? {
          pathname: '/(tabs)/profile/communication',
          params: { email: encodeURIComponent(email) },
        }
      : { pathname: '/(tabs)/profile/communication' };
  }

  return '/(tabs)';
}
