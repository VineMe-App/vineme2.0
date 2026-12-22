import { Badge } from "@/components/ui/badge";
import { stageTerm } from "@/lib/dashboard/terms";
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
