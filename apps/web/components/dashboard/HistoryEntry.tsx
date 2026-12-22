import type { FollowUpHistoryEntry } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { StageDot } from "@/components/dashboard/StageBadge";

const resultDots = {
  added: "bg-(--chart-stage-4)",
  left: "bg-(--chart-left)",
  archived: "bg-(--chart-archived)",
} as const;

export function formatHistoryDate(at: string) {
  return new Date(at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

/** Circles mean status, so anything else in a history gets a blue diamond. */
function HistoryMarker({ entry }: { entry: Pick<FollowUpHistoryEntry, "kind" | "stage" | "result"> }) {
  if (entry.stage !== undefined) {
    return <StageDot stage={entry.stage} className="size-2.5" />;
  }
  if (entry.result) {
    return (
      <span
        aria-hidden
        className={cn("size-2.5 rounded-full", resultDots[entry.result])}
      />
    );
  }
  return <span aria-hidden className="size-[9px] rotate-45 rounded-[1.5px] bg-info" />;
}

/**
 * One line of a request's history: what happened, then when, where and who.
 * Any note text sits in a box underneath. `context` names the group in the
 * member drawer. `when` replaces the date, for something not saved yet.
 */
export function HistoryEntry({
  entry,
  context,
  when,
}: {
  entry: Omit<FollowUpHistoryEntry, "at"> & { at?: string };
  context?: string;
  when?: string;
}) {
  const isNote = entry.kind === "note";
  const detail = isNote ? entry.text : entry.detail;
  return (
    <li className="flex gap-3 text-sm">
      <span className="flex h-5 w-2.5 shrink-0 items-center justify-center">
        <HistoryMarker entry={entry} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">
          {isNote ? "Note" : entry.text}
        </p>
        <p className="mt-0.5 text-muted-foreground text-xs">
          {[
            context,
            when ?? (entry.at ? formatHistoryDate(entry.at) : undefined),
            entry.by ? `by ${entry.by}` : undefined,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {detail ? (
          <p className="mt-1.5 whitespace-pre-line rounded-lg bg-muted px-3 py-2">
            {detail}
          </p>
        ) : null}
      </div>
    </li>
  );
}
