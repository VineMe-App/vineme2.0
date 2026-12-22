import type { FurthestStage } from "@/lib/dashboard/types";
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
