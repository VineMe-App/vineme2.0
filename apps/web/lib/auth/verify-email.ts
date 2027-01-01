const CONTROL_CHAR_REGEX = /[\u0000-\u001f\u007f]/;

/**
 * Allows only safe relative app paths (e.g. `/profile/communication`, `/onboarding`).
 * Rejects external URLs, protocol-relative URLs, backslashes, and control characters.
 */
export function sanitizeRedirectPath(
  value: string | null | undefined
): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    trimmed.includes("://") ||
    CONTROL_CHAR_REGEX.test(trimmed)
  ) {
    return null;
  }

  return trimmed;
}

export interface VerifyEmailDeepLinkResult {
  deepLink: string;
  hasTokens: boolean;
  redirect: string | null;
  errorDescription: string | null;
}

/**
 * Parses Supabase verification parameters from both `window.location.search`
 * and `window.location.hash` and builds a sanitized `vineme://auth/verify-email`
 * deep link. Never exposes raw tokens in `errorDescription`.
 */
export function buildVerifyEmailDeepLink(
  search: string,
  hash: string
): VerifyEmailDeepLinkResult {
  const urlParams = new URLSearchParams(search.replace(/^\?/, ""));
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));

  hashParams.forEach((value, key) => {
    if (!urlParams.has(key)) {
      urlParams.set(key, value);
    }
  });

  const accessToken = urlParams.get("access_token");
  const refreshToken = urlParams.get("refresh_token");
  const redirect = sanitizeRedirectPath(urlParams.get("redirect"));
  const email = urlParams.get("email");
  const type = urlParams.get("type");
  const errorDescription = urlParams.get("error_description");

  const params = new URLSearchParams();
  if (accessToken) params.append("access_token", accessToken);
  if (refreshToken) params.append("refresh_token", refreshToken);
  if (redirect) params.append("redirect", redirect);
  if (email) params.append("email", email);
  if (type) params.append("type", type);

  const queryString = params.toString();
  const deepLink = queryString
    ? `vineme://auth/verify-email?${queryString}`
    : "vineme://auth/verify-email";

  return {
    deepLink,
    hasTokens: Boolean(accessToken && refreshToken),
    redirect,
    errorDescription,
  };
}
