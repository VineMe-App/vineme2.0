import { stages } from "@/lib/dashboard/terms";
import type { FollowUp } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";

const stageLabels = [
  stages.notContacted.label,
  stages.reachedOut.label,
  stages.spokenTo.label,
  stages.attended.label,
];

/** The request's current stage, 0 (Not contacted) to 3 (Attended), from its steps. */
export function currentStageIndex(person: FollowUp): number {
  if (person.progress.attended) return 3;
  if (person.progress.invited) return 2;
  if (person.progress.reachedOut) return 1;
  return 0;
}

/**
 * Where a request has got to (component audit, "Progress stepper"): one
 * segment per stage, filled pink up to the current one, with the current stage
 * named in the header so colour is never the only signal.
 */
export function FollowUpStepper({
  person,
  title = "Progress",
  className,
}: {
  person: FollowUp;
  title?: string;
  className?: string;
}) {
  const current = currentStageIndex(person);
  const currentLabel = stageLabels[current];

  return (
    <div
      className={cn("flex flex-col gap-3 rounded-2xl border bg-card p-4", className)}
      role="group"
      aria-label={`${title}: ${currentLabel}, stage ${current + 1} of ${stageLabels.length}`}
    >
      <div aria-hidden className="flex items-baseline justify-between gap-3">
        <span className="font-semibold text-vm-label-lg">{title}</span>
        <span className="font-medium text-muted-foreground text-vm-meta">
          {currentLabel}
        </span>
      </div>
      <div aria-hidden className="flex gap-1">
        {stageLabels.map((label, index) => (
          <span
            key={label}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              index <= current ? "bg-primary" : "bg-input dark:bg-border",
            )}
          />
        ))}
      </div>
      <div aria-hidden className="flex justify-between gap-2">
        {stageLabels.map((label, index) => (
          <span
            key={label}
            className={cn(
              "whitespace-nowrap text-vm-label-sm",
              index === current
                ? "font-semibold text-foreground"
                : "text-muted-foreground",
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
