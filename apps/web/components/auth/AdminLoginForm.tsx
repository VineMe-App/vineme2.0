"use client";

import type { Country } from "@vineme/shared/src/countries";
import { MailIcon, SmartphoneIcon } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DEFAULT_COUNTRY } from "@/components/ui/country-code-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OtpInput } from "@/components/ui/otp-input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { toInternationalNumber } from "@/lib/auth/phone-number";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type LoginStep = "identifier" | "code";
type LoginMethod = "email" | "phone";

export default function AdminLoginForm() {
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("email");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState("");
  // The email or international phone number the code was sent to.
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<LoginStep>("identifier");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  /** The last code tried was wrong: the boxes turn red until it changes. */
  const [codeInvalid, setCodeInvalid] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSendCode = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!isSupabaseConfigured()) {
      setError("Supabase login is not configured for this website yet.");
      return;
    }

    const parsedIdentifier =
      loginMethod === "email"
        ? { method: "email" as const, value: email.trim().toLowerCase() }
        : {
            method: "phone" as const,
            value: toInternationalNumber(country.dialCode, phone),
          };
    if (!parsedIdentifier.value) {
      setError(
        loginMethod === "email"
          ? "Enter your church admin email address."
          : "Enter your phone number.",
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const { createBrowserSupabaseClient } = await import(
        "@/lib/supabase/client"
      );
      const supabase = createBrowserSupabaseClient();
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
        setError(signInError.message);
        return;
      }

      setIdentifier(parsedIdentifier.value);
      setStep("code");
      setMessage(
        parsedIdentifier.method === "email"
          ? "We sent a sign-in code to your email."
          : "We sent a sign-in code to your phone."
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
    setCodeInvalid(false);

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
      const supabase = createBrowserSupabaseClient();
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
        setCodeInvalid(true);
        return;
      }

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

  const feedback = (
    <>
      {message ? (
        <Alert variant="info">
          <AlertDescription className="text-foreground">{message}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="error">
          <AlertDescription className="text-foreground">{error}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );

  if (step === "code") {
    return (
      <form className="space-y-5" onSubmit={handleVerifyCode}>
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Verification code</Label>
          <OtpInput
            id="code"
            name="code"
            value={code}
            onValueChange={(next) => {
              setCode(next);
              setCodeInvalid(false);
            }}
            invalid={codeInvalid}
            disabled={isSubmitting}
            className="justify-center"
            aria-describedby={codeInvalid ? "code-error code-help" : "code-help"}
          />
          {codeInvalid ? (
            <p id="code-error" role="alert" className="text-destructive-foreground text-vm-body-md">
              That code didn&apos;t work. Check it and try again.
            </p>
          ) : null}
          <p id="code-help" className="text-muted-foreground text-xs">
            Enter the 6-digit code we sent to {identifier}.
          </p>
        </div>

        <Button type="submit" size="xl" className="w-full" loading={isSubmitting}>
          Verify and sign in
        </Button>

        <Button
          type="button"
          variant="link"
          className="w-full"
          onClick={() => {
            setStep("identifier");
            setCode("");
            setCodeInvalid(false);
            setError("");
            setMessage("");
          }}
        >
          Use a different email or phone
        </Button>

        {feedback}
      </form>
    );
  }

  return (
    <form className="space-y-5" onSubmit={handleSendCode}>
      <Tabs
        value={loginMethod}
        onValueChange={(value) => {
          if (value === "email" || value === "phone") {
            setLoginMethod(value);
            setError("");
          }
        }}
      >
        <TabsList aria-label="Sign in with" className="w-full">
          <TabsTab value="email" className="flex-1">
            <MailIcon aria-hidden="true" />
            Email
          </TabsTab>
          <TabsTab value="phone" className="flex-1">
            <SmartphoneIcon aria-hidden="true" />
            Phone
          </TabsTab>
        </TabsList>
      </Tabs>

      {loginMethod === "email" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="identifier">Church admin email</Label>
          <Input
            id="identifier"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="you@church.org"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="phone">Mobile number</Label>
          <PhoneInput
            id="phone"
            name="phone"
            placeholder="7700 900123"
            country={country}
            onCountryChange={setCountry}
            value={phone}
            onValueChange={setPhone}
          />
        </div>
      )}

      <Button type="submit" size="xl" className="w-full" loading={isSubmitting}>
        Send sign-in code
      </Button>

      {feedback}
    </form>
  );
}
