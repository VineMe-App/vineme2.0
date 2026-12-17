import type { FurthestStage, Member } from "@/lib/dashboard/types";
import { outcomes, stages } from "@/lib/dashboard/terms";

const furthestStageLabels: Record<FurthestStage, string> = {
  connected: outcomes.connected.label,
  spoken_to: stages.spokenTo.label,
  reached_out: stages.reachedOut.label,
  not_contacted: stages.notContacted.label,
  archived: outcomes.archived.label,
  no_requests: outcomes.noRequests.label,
  check_data: "Check data",
};

/** The furthest stage, in the glossary's words. */
export function furthestStageLabel(stage: FurthestStage): string {
  return furthestStageLabels[stage] ?? "Check data";
}

/**
 * "+3 more requests pending", when they have open requests beyond the one the
 * furthest stage already describes. Null when there's nothing more.
 */
export function morePendingLabel(
  member: Pick<Member, "furthestStage" | "pendingRequests">,
): string | null {
  const describedByStage = ["spoken_to", "reached_out", "not_contacted"].includes(
    member.furthestStage,
  )
    ? 1
    : 0;
  const more = member.pendingRequests - describedByStage;
  if (more <= 0) return null;
  const noun = more === 1 ? "request" : "requests";
  return describedByStage ? `+${more} more ${noun} pending` : `${more} ${noun} pending`;
}

/** "2 · Outreach Connect, Central…", or "None" for no groups. */
export function groupsLabel(groups: string[], maxLength = 28): string {
  if (groups.length === 0) return "None";
  const names = groups.join(", ");
  const cut = names.length > maxLength ? `${names.slice(0, maxLength).trimEnd()}…` : names;
  return `${groups.length} · ${cut}`;
}
