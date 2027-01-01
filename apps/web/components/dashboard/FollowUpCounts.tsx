import type { FollowUpCount, FollowUpState } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";

const stateDots: Record<FollowUpState, string> = {
  needs_attention: "bg-(--chart-needs-attention)",
  on_track: "bg-(--chart-on-track)",
  needs_first_contact: "bg-(--chart-needs-first-contact)",
};

/**
 * The coloured dot for a follow-up state: red needs attention, green on track,
 * grey needs first contact. Decoration only: always put words next to it.
 */
export function FollowUpStateDot({
  state,
  onLight = false,
  className,
}: {
  state: FollowUpState;
  /** On white, where Needs first contact needs a darker dot. */
  onLight?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        onLight && state === "needs_first_contact"
          ? "bg-muted-foreground"
          : stateDots[state],
        className,
      )}
    />
  );
}

/**
 * How many people are in each follow-up state, as a dot, the number and the
 * words: "3 need attention". States with nobody in them are left out.
 */
export function FollowUpCounts({
  counts,
  onLight = false,
  className,
}: {
  counts: FollowUpCount[];
  /** On white, where Needs first contact needs a darker dot. */
  onLight?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("flex flex-wrap items-center gap-x-6 gap-y-1", className)}>
      {counts.map(({ state, count, label }) => (
        <span
          key={state}
          className={cn(
            "flex items-center whitespace-nowrap font-medium text-sm",
            onLight ? "gap-1.5 text-foreground" : "gap-2",
          )}
        >
          <FollowUpStateDot
            state={state}
            onLight={onLight}
            className={onLight ? undefined : "size-2.5"}
          />
          {count} {label}
        </span>
      ))}
    </span>
  );
}
