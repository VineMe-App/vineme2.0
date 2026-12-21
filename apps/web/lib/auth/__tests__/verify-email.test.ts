import { describe, expect, it } from "vitest";
import {
  buildVerifyEmailDeepLink,
  sanitizeRedirectPath,
} from "../verify-email";

describe("sanitizeRedirectPath", () => {
  it("allows safe relative app paths", () => {
    expect(sanitizeRedirectPath("/profile/communication")).toBe(
      "/profile/communication"
    );
    expect(sanitizeRedirectPath("/onboarding")).toBe("/onboarding");
    expect(sanitizeRedirectPath("/")).toBe("/");
  });

  it("rejects external URLs, protocol-relative paths, backslashes, and control characters", () => {
    expect(sanitizeRedirectPath("https://evil.example/phish")).toBeNull();
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBeNull();
    expect(sanitizeRedirectPath("//evil.example/path")).toBeNull();
    expect(sanitizeRedirectPath("/\\evil.example/path")).toBeNull();
    expect(sanitizeRedirectPath("/ok\\evil")).toBeNull();
    expect(sanitizeRedirectPath("/ok\nHeader: bad")).toBeNull();
    expect(sanitizeRedirectPath("relative/no-slash")).toBeNull();
    expect(sanitizeRedirectPath(null)).toBeNull();
    expect(sanitizeRedirectPath(undefined)).toBeNull();
  });
});

describe("buildVerifyEmailDeepLink", () => {
  it("merges query and hash parameters and preserves valid tokens and relative redirect", () => {
    const result = buildVerifyEmailDeepLink(
      "?redirect=/profile/communication&email=user%40example.com&type=email_change",
      "#access_token=tok_access&refresh_token=tok_refresh"
    );

    expect(result.hasTokens).toBe(true);
    expect(result.redirect).toBe("/profile/communication");
    expect(result.errorDescription).toBeNull();

    const parsed = new URL(result.deepLink);
    expect(parsed.protocol).toBe("vineme:");
    expect(`${parsed.host}${parsed.pathname}`).toBe("auth/verify-email");
    expect(parsed.searchParams.get("access_token")).toBe("tok_access");
    expect(parsed.searchParams.get("refresh_token")).toBe("tok_refresh");
    expect(parsed.searchParams.get("redirect")).toBe("/profile/communication");
    expect(parsed.searchParams.get("email")).toBe("user@example.com");
    expect(parsed.searchParams.get("type")).toBe("email_change");
  });

  it("strips unsafe redirect targets from deep links", () => {
    const result = buildVerifyEmailDeepLink(
      "?redirect=https%3A%2F%2Fevil.example%2Fphish&email=user%40example.com",
      "#access_token=tok1&refresh_token=tok2"
    );

    expect(result.redirect).toBeNull();
    expect(result.deepLink).not.toContain("evil.example");
    const parsed = new URL(result.deepLink);
    expect(parsed.searchParams.get("redirect")).toBeNull();
  });

  it("captures error_description without leaking tokens", () => {
    const result = buildVerifyEmailDeepLink(
      "",
      "#error=access_denied&error_description=Email+link+is+invalid+or+has+expired"
    );

    expect(result.hasTokens).toBe(false);
    expect(result.errorDescription).toBe(
      "Email link is invalid or has expired"
    );
    expect(result.deepLink).toBe("vineme://auth/verify-email");
  });
});
