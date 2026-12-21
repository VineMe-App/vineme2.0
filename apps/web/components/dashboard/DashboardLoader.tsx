"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/spinner";

// A fast response skips the animation entirely. Once it appears, let it
// settle for at least 400 ms, even when the request finishes mid-frame.
export function usePageLoader(pending: boolean, label: string, inline = false) {
  const [phase, setPhase] = useState<"waiting" | "holding" | "shown" | "slow">(
    "waiting",
  );
  useEffect(() => {
    if (!pending || phase !== "waiting") return;
    const delay = setTimeout(() => setPhase("holding"), 250);
    return () => clearTimeout(delay);
  }, [pending, phase]);
  useEffect(() => {
    if (phase !== "holding") return;
    const end = setTimeout(() => setPhase("shown"), 400);
    return () => clearTimeout(end);
  }, [phase]);
  useEffect(() => {
    if (!pending || inline) return;
    const slow = setTimeout(() => setPhase("slow"), 5000);
    return () => clearTimeout(slow);
  }, [pending, inline]);
  if (!pending && phase !== "holding") {
    if (phase !== "waiting") setPhase("waiting");
    return null;
  }
  if (inline)
    return phase === "waiting" ? (
      <span aria-busy="true" />
    ) : (
      <Spinner aria-label={label} />
    );
  return (
    <div
      className="flex min-h-[60dvh] flex-col items-center justify-center gap-4"
      aria-busy="true"
    >
      {phase !== "waiting" && (
        <Spinner
          page
          className="size-24 motion-safe:animate-in motion-safe:fade-in"
          aria-label={label}
        />
      )}
      {phase === "slow" && (
        <p className="text-muted-foreground">
          Still loading. This is taking longer than usual.
        </p>
      )}
    </div>
  );
}

export function DashboardLoader({ label }: { label: string }) {
  return usePageLoader(true, label);
}
