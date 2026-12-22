import type { FollowUpCount } from "@/lib/dashboard/follow-up-utils";
import type { FollowUpState } from "@/lib/dashboard/types";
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
  className,
}: {
  state: FollowUpState;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("size-2 shrink-0 rounded-full", stateDots[state], className)}
    />
  );
}

/**
 * How many people are in each follow-up state, as a dot, the number and the
 * words: "3 need attention". States with nobody in them are left out.
 */
export function FollowUpCounts({
  counts,
  className,
}: {
  counts: FollowUpCount[];
  className?: string;
}) {
  return (
    <span className={cn("flex flex-wrap items-center gap-x-6 gap-y-1", className)}>
      {counts.map(({ state, count, label }) => (
        <span
          key={state}
          className="flex items-center gap-2 whitespace-nowrap font-medium text-sm"
        >
          <FollowUpStateDot state={state} className="size-2.5" />
          {count} {label}
        </span>
      ))}
    </span>
  );
}
