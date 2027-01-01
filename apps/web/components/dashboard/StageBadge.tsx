import { Badge } from "@/components/ui/badge";
import { furthestStageLabel } from "@/lib/dashboard/member-status";
import { stageTerm } from "@/lib/dashboard/terms";
import type { FurthestStage } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";

const stageDots = [
  "bg-(--chart-stage-1)",
  "bg-(--chart-stage-2)",
  "bg-(--chart-stage-3)",
  "bg-(--chart-stage-4)",
] as const;

/**
 * The coloured dot for a stage (0 Not contacted to 3 Attended). Decoration
 * only: always put the stage's name next to it. `onDark` is for dark rows,
 * where Not contacted needs its light colour.
 */
export function StageDot({
  stage,
  onDark = false,
  className,
}: {
  stage: number;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        onDark && stage <= 0
          ? "bg-(--chart-stage-1-on-dark)"
          : (stageDots[stage] ?? stageDots[0]),
        className,
      )}
    />
  );
}

/** A stage as a white badge: its dot beside dark text. */
export function StageBadge({
  stage,
  label = stageTerm(stage).label,
}: {
  stage: number;
  label?: string;
}) {
  return (
    <Badge variant="outline" className="gap-1.5 bg-card px-1.5">
      <StageDot stage={stage} />
      {label}
    </Badge>
  );
}

const furthestStageDots: Record<FurthestStage, string | null> = {
  connected: "bg-(--chart-stage-4)",
  spoken_to: "bg-(--chart-stage-3)",
  reached_out: "bg-(--chart-stage-2)",
  not_contacted: "bg-(--chart-stage-1)",
  archived: "bg-(--chart-archived)",
  no_requests: "bg-(--chart-no-requests)",
  check_data: null,
};

/** How far a person has got, as the same white badge. For Members. */
export function FurthestStageBadge({ stage }: { stage: FurthestStage }) {
  const dot = furthestStageDots[stage];
  return (
    <Badge variant="outline" size="lg" className="gap-1.5 bg-card px-1.5">
      {dot ? (
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dot)} />
      ) : null}
      {furthestStageLabel(stage)}
    </Badge>
  );
}
