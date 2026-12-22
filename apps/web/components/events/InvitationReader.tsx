"use client";

import { useEffect, useState } from "react";
import type { EventInvitation } from "@vineme/shared";
import { SignInForm } from "@/components/auth/AdminLoginForm";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { Invitation } from "./Invitation";

type ReaderState =
  | "loading"
  | "failed"
  | {
      invitation: EventInvitation | null;
      signedIn: boolean;
      client: ReturnType<typeof createBrowserSupabaseClient>;
    };

export function InvitationReader({ id }: { id: string }) {
  const [state, setState] = useState<ReaderState>("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const client = createBrowserSupabaseClient({ detectSessionInUrl: false });
    let signedIn = false;
    let generation = 0;
    let timer: ReturnType<typeof setTimeout>;

    // Never reuse an earlier response after sign-out, a session change or
    // restoration from the browser's back-forward cache.
    function refresh() {
      const request = ++generation;
      clearTimeout(timer);
      // Keep the OTP form mounted while someone switches apps to read a code.
      setState((previous) =>
        typeof previous === "object" &&
        !previous.invitation &&
        !previous.signedIn
          ? previous
          : "loading",
      );
      if (document.hidden) return;
      // Issue the POST outside the Supabase auth callback.
      timer = setTimeout(async () => {
        try {
          const { data, error } = await client
            .rpc("get_event_invitation", { event_id: id })
            .maybeSingle();
          if (generation !== request) return;
          if (error) throw new Error("Invitation request failed");
          setState({
            client,
            signedIn,
            invitation: data as EventInvitation | null,
          });
        } catch {
          if (generation === request) setState("failed");
        }
      }, 0);
    }

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_, session) => {
      signedIn = Boolean(session);
      refresh();
    });
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      generation++;
      clearTimeout(timer);
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [id, attempt]);

  if (!isSupabaseConfigured())
    return <p>Invitations are unavailable right now.</p>;
  if (state === "loading") return <p role="status">Opening invitation…</p>;
  if (state === "failed")
    return (
      <div role="alert">
        We couldn’t open this invitation.{" "}
        <button className="underline" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </div>
    );
  return (
    <>
      {state.invitation ? (
        <Invitation event={state.invitation} />
      ) : (
        <div className="space-y-5 rounded-2xl border border-brand-dark/10 p-6">
          <h2 className="text-2xl font-extrabold">Invitation unavailable</h2>
          <p>
            This event may be private or unpublished. Check the link with the
            organiser.
          </p>
          {!state.signedIn && (
            <details>
              <summary className="mb-4 cursor-pointer font-bold underline">
                Sign in for church-only invitations
              </summary>
              <SignInForm invitationClient={state.client} />
            </details>
          )}
        </div>
      )}
      {state.signedIn && (
        <button
          type="button"
          className="mt-6 cursor-pointer underline"
          onClick={async () => {
            const { error } = await state.client.auth.signOut({
              scope: "local",
            });
            if (error) setState("failed");
          }}
        >
          Sign out on this device
        </button>
      )}
    </>
  );
}
