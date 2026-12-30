import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  clientModuleLoaded,
  mockCreateBrowserSupabaseClient,
  mockSignInWithOtp,
  mockVerifyOtp,
  mockSignOut,
  mockSingle,
} = vi.hoisted(() => ({
  clientModuleLoaded: vi.fn(),
  mockCreateBrowserSupabaseClient: vi.fn(),
  mockSignInWithOtp: vi.fn(),
  mockVerifyOtp: vi.fn(),
  mockSignOut: vi.fn(),
  mockSingle: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => {
  clientModuleLoaded();
  return {
    createBrowserSupabaseClient: mockCreateBrowserSupabaseClient,
  };
});

import AdminLoginForm from "@/components/auth/AdminLoginForm";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const webRoot = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "../../.."
);

function setInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  );
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("AdminLoginForm lazy Supabase loading", () => {
  let container: HTMLDivElement;
  let root: Root;
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateBrowserSupabaseClient.mockReturnValue({
      auth: {
        signInWithOtp: mockSignInWithOtp,
        verifyOtp: mockVerifyOtp,
        signOut: mockSignOut,
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            single: mockSingle,
          }),
        }),
      }),
    });

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();

    if (originalSupabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    }

    if (originalSupabaseAnonKey === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseAnonKey;
    }
  });

  it("does not statically import @supabase/supabase-js or @/lib/supabase/client", () => {
    const loginFormSource = readFileSync(
      path.join(webRoot, "components/auth/AdminLoginForm.tsx"),
      "utf8"
    );
    const configSource = readFileSync(
      path.join(webRoot, "lib/supabase/config.ts"),
      "utf8"
    );

    const staticSupabaseImport =
      /^\s*import\s+[\s\S]*?from\s+["'](@supabase\/supabase-js|@\/lib\/supabase\/client)["']/m;

    expect(staticSupabaseImport.test(loginFormSource)).toBe(false);
    expect(staticSupabaseImport.test(configSource)).toBe(false);
  });

  it("does not load the Supabase client on initial render or when unconfigured", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    act(() => {
      root.render(<AdminLoginForm />);
    });

    expect(clientModuleLoaded).not.toHaveBeenCalled();

    const form = container.querySelector("form") as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });

    expect(clientModuleLoaded).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Supabase login is not configured for this website yet."
    );
  });

  it("dynamically loads Supabase client on submit and preserves OTP verification flow", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

    mockSignInWithOtp.mockResolvedValue({ error: null });
    mockVerifyOtp.mockResolvedValue({
      data: { user: { id: "admin-user-1" } },
      error: null,
    });
    mockSingle.mockResolvedValue({
      data: { roles: ["member"] },
      error: null,
    });
    mockSignOut.mockResolvedValue({ error: null });

    act(() => {
      root.render(<AdminLoginForm />);
    });

    expect(clientModuleLoaded).not.toHaveBeenCalled();

    const identifierInput = container.querySelector(
      "#identifier"
    ) as HTMLInputElement;
    act(() => {
      setInputValue(identifierInput, "admin@church.org");
    });

    const identifierForm = container.querySelector("form") as HTMLFormElement;
    await act(async () => {
      identifierForm.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });

    expect(clientModuleLoaded).toHaveBeenCalledTimes(1);
    expect(mockCreateBrowserSupabaseClient).toHaveBeenCalledTimes(1);
    expect(mockSignInWithOtp).toHaveBeenCalledWith({
      email: "admin@church.org",
      options: { shouldCreateUser: false },
    });
    expect(container.textContent).toContain(
      "We sent a sign-in code to your email."
    );

    const codeInput = container.querySelector("#code") as HTMLInputElement;
    act(() => {
      setInputValue(codeInput, "123456");
    });

    const codeForm = container.querySelector("form") as HTMLFormElement;
    await act(async () => {
      codeForm.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });

    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: "admin@church.org",
      token: "123456",
      type: "email",
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(
      "This dashboard is only available to church admins."
    );
  });
  it("signs in with a phone number, joining the country code and the number", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    mockSignInWithOtp.mockResolvedValue({ error: null });
    mockVerifyOtp.mockResolvedValue({ data: { user: null }, error: null });

    act(() => {
      root.render(<AdminLoginForm />);
    });

    const phoneTab = [...container.querySelectorAll('[role="tab"]')].find(
      (tab) => tab.textContent === "Phone"
    ) as HTMLElement;
    await act(async () => {
      phoneTab.click();
    });

    // The country code picker starts on the United Kingdom.
    expect(container.textContent).toContain("+44");

    const phoneInput = container.querySelector("#phone") as HTMLInputElement;
    act(() => {
      setInputValue(phoneInput, "07700 900123");
    });

    await act(async () => {
      (container.querySelector("form") as HTMLFormElement).dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });

    expect(mockSignInWithOtp).toHaveBeenCalledWith({
      phone: "+447700900123",
      options: { shouldCreateUser: false },
    });
    expect(container.textContent).toContain(
      "We sent a sign-in code to your phone."
    );

    // Six separate boxes for the code.
    expect(container.querySelectorAll('[data-slot="otp-input"] input')).toHaveLength(6);

    act(() => {
      setInputValue(container.querySelector("#code") as HTMLInputElement, "654321");
    });
    await act(async () => {
      (container.querySelector("form") as HTMLFormElement).dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });

    expect(mockVerifyOtp).toHaveBeenCalledWith({
      phone: "+447700900123",
      token: "654321",
      type: "sms",
    });
  });
});
