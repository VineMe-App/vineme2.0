"use client";

import { Spinner } from "@/components/ui/spinner";
import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { buildVerifyEmailDeepLink } from "@/lib/auth/verify-email";
import { VineMeLogo } from "@/components/shared/VineMeLogo";
import { Alert, AlertDescription } from "@/components/ui/alert";

const FALLBACK_DELAY_MS = 2000;
const COPY_FEEDBACK_MS = 2500;

export default function VerifyEmailPage() {
  const [deepLink, setDeepLink] = useState("vineme://auth/verify-email");
  const [errorDescription, setErrorDescription] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">(
    "idle"
  );

  useEffect(() => {
    const parsed = buildVerifyEmailDeepLink(
      window.location.search,
      window.location.hash
    );

    // Attempt to hand off directly to the installed VineMe mobile app.
    try {
      window.location.assign(parsed.deepLink);
    } catch {
      // Fall through to interactive fallback if browser blocks custom schemes.
    }

    const timer = window.setTimeout(() => {
      setDeepLink(parsed.deepLink);
      setErrorDescription(parsed.errorDescription);
      setShowFallback(true);
    }, FALLBACK_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(deepLink);
        setCopyStatus("copied");
        window.setTimeout(() => setCopyStatus("idle"), COPY_FEEDBACK_MS);
        return;
      }
      setCopyStatus("error");
    } catch {
      setCopyStatus("error");
    }
  };

  return (
    <section className="flex min-h-[calc(100vh-5rem)] items-center justify-center bg-brand-beige px-5 py-16 sm:px-6 lg:py-24">
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 shadow-2xl shadow-brand-dark/10 sm:p-10">
        <div className="mb-8 flex justify-center">
          <VineMeLogo
            variant="wordmark"
            alt="VineMe"
            width={180}
            height={49}
            className="h-9 w-auto"
            priority
          />
        </div>

        {!showFallback ? (
          <div className="text-center" role="status" aria-live="polite">
            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#FFECEF]">
              <Spinner
                className="size-7"
                aria-hidden="true"
              />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-pink">
              Email verification
            </p>
            <h1 className="mt-2 font-heading text-3xl font-black text-foreground">
              Verifying your email...
            </h1>
            <p className="mt-3 text-base leading-7 text-foreground/75">
              Opening the VineMe app to finish confirming your email address.
            </p>
          </div>
        ) : (
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-pink">
              Email verification
            </p>
            <h1 className="mt-2 font-heading text-3xl font-black text-foreground">
              Open VineMe App
            </h1>
            <p className="mt-3 text-base leading-7 text-foreground/75">
              {errorDescription
                ? "This verification link may have expired or already been used. Open VineMe to request a fresh link."
                : "If the VineMe app didn't open automatically, use the button below or copy the app link to continue."}
            </p>

            <ol className="mx-auto mt-6 max-w-sm space-y-2 text-left text-sm leading-6 text-foreground/80">
              <li>1. Make sure the VineMe app is installed on your phone.</li>
              <li>
                2. Tap <strong className="text-foreground">Open VineMe App</strong>{" "}
                below.
              </li>
              <li>
                3. If your browser blocks the prompt, copy the link and open it
                from your mobile browser.
              </li>
            </ol>

            <div className="mt-8 flex flex-col gap-3">
              <a
                href={deepLink}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#BA005C] px-6 py-3 text-base font-bold text-white transition-colors duration-150 hover:bg-[#9E004E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Open VineMe App
              </a>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-[#FFFDF5] px-6 py-3 text-base font-bold text-foreground transition-colors duration-150 hover:bg-[#FFECEF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
              >
                {copyStatus === "copied" ? (
                  <>
                    <Check
                      className="h-4 w-4 text-[#007A55]"
                      aria-hidden="true"
                    />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copy App Link
                  </>
                )}
              </button>

              {copyStatus === "error" && (
                <Alert variant="error" className="text-left">
                  <AlertDescription className="text-foreground">
                    Could not copy automatically. Tap &ldquo;Open VineMe
                    App&rdquo; above to continue.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
