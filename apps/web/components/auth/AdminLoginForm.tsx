"use client";

import { useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type LoginStep = "identifier" | "code";
type LoginMethod = "email" | "phone";

function parseIdentifier(value: string) {
  const trimmed = value.trim();

  if (trimmed.includes("@")) {
    return {
      method: "email" as const,
      value: trimmed.toLowerCase(),
    };
  }

  return {
    method: "phone" as const,
    value: trimmed.replace(/[\s()-]/g, ""),
  };
}

export default function AdminLoginForm() {
  return <SignInForm />;
}

// Reuse the existing account-only OTP flow. The invitation page observes
// auth changes and requests the link again under the new session's permissions.
export function SignInForm({
  invitationClient,
}: {
  invitationClient?: ReturnType<
    typeof import("@/lib/supabase/client").createBrowserSupabaseClient
  >;
}) {
  const [identifier, setIdentifier] = useState("");
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("email");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<LoginStep>("identifier");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSendCode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!isSupabaseConfigured()) {
      setError("Supabase login is not configured for this website yet.");
      return;
    }

    const parsedIdentifier = parseIdentifier(identifier);
    if (!parsedIdentifier.value) {
      setError("Enter your email address or phone number.");
      return;
    }

    if (
      parsedIdentifier.method === "phone" &&
      !parsedIdentifier.value.startsWith("+")
    ) {
      setError("Enter your phone number in international format, e.g. +447...");
      return;
    }

    setIsSubmitting(true);

    try {
      const { createBrowserSupabaseClient } = await import(
        "@/lib/supabase/client"
      );
      const supabase = invitationClient ?? createBrowserSupabaseClient();
      const { error: signInError } =
        parsedIdentifier.method === "email"
          ? await supabase.auth.signInWithOtp({
              email: parsedIdentifier.value,
              options: {
                shouldCreateUser: false,
              },
            })
          : await supabase.auth.signInWithOtp({
              phone: parsedIdentifier.value,
              options: {
                shouldCreateUser: false,
              },
            });

      if (signInError) {
        setError(
          invitationClient
            ? "We couldn’t send a code. Check your details and try again."
            : signInError.message,
        );
        return;
      }

      setIdentifier(parsedIdentifier.value);
      setLoginMethod(parsedIdentifier.method);
      setStep("code");
      setMessage(
        parsedIdentifier.method === "email"
          ? "We sent a sign-in code to your email."
          : "We sent a sign-in code to your phone.",
      );
    } catch {
      setError("Something went wrong sending your sign-in code.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyCode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");

    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError("Enter the code we sent you.");
      return;
    }

    setIsSubmitting(true);

    try {
      const { createBrowserSupabaseClient } = await import(
        "@/lib/supabase/client"
      );
      const supabase = invitationClient ?? createBrowserSupabaseClient();
      const { data, error: verifyError } =
        loginMethod === "email"
          ? await supabase.auth.verifyOtp({
              email: identifier,
              token: trimmedCode,
              type: "email",
            })
          : await supabase.auth.verifyOtp({
              phone: identifier,
              token: trimmedCode,
              type: "sms",
            });

      if (verifyError || !data.user) {
        setError(verifyError?.message ?? "We could not verify that code.");
        return;
      }

      if (invitationClient) return;

      const { data: profile, error: profileError } = await supabase
        .from("users")
        .select("roles")
        .eq("id", data.user.id)
        .single();

      const roles = Array.isArray(profile?.roles) ? profile.roles : [];

      if (profileError || !roles.includes("church_admin")) {
        await supabase.auth.signOut();
        setError("This dashboard is only available to church admins.");
        return;
      }

      window.location.href = "/dashboard";
    } catch {
      setError("Something went wrong verifying your access.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (step === "code") {
    return (
      <form className="space-y-5" onSubmit={handleVerifyCode}>
        <div>
          <label htmlFor="code" className="text-sm font-black text-brand-dark">
            Verification code
          </label>
          <input
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Enter 6-digit code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="mt-2 w-full rounded-xl border border-brand-dark/15 px-4 py-3 text-brand-dark outline-none transition-colors placeholder:text-brand-dark/35 focus:border-brand-pink"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="block w-full rounded-xl bg-brand-pink px-6 py-4 text-center font-black text-white shadow-lg shadow-brand-pink/20 transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Checking access..." : "Verify and sign in"}
        </button>

        <button
          type="button"
          onClick={() => {
            setStep("identifier");
            setCode("");
            setError("");
            setMessage("");
          }}
          className="w-full text-sm font-black text-brand-pink hover:text-brand-dark"
        >
          Use a different email or phone
        </button>

        {message ? (
          <p className="text-sm leading-6 text-brand-dark/65">{message}</p>
        ) : null}
        {error ? (
          <p className="text-sm font-bold leading-6 text-brand-pink">{error}</p>
        ) : null}
      </form>
    );
  }

  return (
    <form className="space-y-5" onSubmit={handleSendCode}>
      <div>
        <label
          htmlFor="identifier"
          className="text-sm font-black text-brand-dark"
        >
          {invitationClient
            ? "VineMe email or phone"
            : "Church admin email or phone"}
        </label>
        <input
          id="identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          placeholder="you@church.org or +447..."
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          className="mt-2 w-full rounded-xl border border-brand-dark/15 px-4 py-3 text-brand-dark outline-none transition-colors placeholder:text-brand-dark/35 focus:border-brand-pink"
        />
        <p className="mt-2 text-xs leading-5 text-brand-dark/55">
          Use international format for phone numbers, e.g. +447...
        </p>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="block w-full rounded-xl bg-brand-pink px-6 py-4 text-center font-black text-white shadow-lg shadow-brand-pink/20 transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Sending code..." : "Send sign-in code"}
      </button>

      {message ? (
        <p className="text-sm leading-6 text-brand-dark/65">{message}</p>
      ) : null}
      {error ? (
        <p className="text-sm font-bold leading-6 text-brand-pink">{error}</p>
      ) : null}
    </form>
  );
}
