import type {
  FollowUp,
  FollowUpCount,
  FollowUpState,
  FollowUpStep,
} from "@/lib/dashboard/types";
import { followUpStateAfter, stages } from "@/lib/dashboard/terms";

export type FollowUpSectionId = "needs-attention" | "on-track" | "attended";

export function getFollowUpSection(person: FollowUp): FollowUpSectionId {
  if (person.progress.attended) return "attended";
  if (person.overdueDays) return "needs-attention";
  return "on-track";
}

export type FollowUpStage =
  | "not-reached"
  | "reached-out"
  | "invited"
  | "attended";

export function getFollowUpStage(
  person: Pick<FollowUp, "progress">,
): FollowUpStage {
  if (person.progress.attended) return "attended";
  if (person.progress.invited) return "invited";
  if (person.progress.reachedOut) return "reached-out";
  return "not-reached";
}

/** Each stage as its `journey_status` number, for its colour and label. */
export const stageNumbers: Record<FollowUpStage, number> = {
  "not-reached": 0,
  "reached-out": 1,
  invited: 2,
  attended: 3,
};

/** How many people are in each follow-up state, leaving out the empty ones. */
export function getFollowUpCounts(
  people: { followUp: FollowUpState | null }[],
): FollowUpCount[] {
  return (["needs_attention", "on_track", "needs_first_contact"] as const)
    .map((state) => {
      const count = people.filter((person) => person.followUp === state).length;
      return { state, count, label: followUpStateAfter(state, count) };
    })
    .filter(({ count }) => count > 0);
}

/**
 * Most needing attention first, then most pending, then A to Z. Groups and the
 * leader view on Follow-ups both use it, so they list groups in one order.
 */
export function compareByAttention(a: AttentionOrder, b: AttentionOrder): number {
  return (
    b.needAttention - a.needAttention ||
    b.pending - a.pending ||
    a.name.localeCompare(b.name)
  );
}

interface AttentionOrder {
  needAttention: number;
  pending: number;
  /** The group's name. */
  name: string;
}

/** Longest overdue first, then longest waiting. */
export function compareByUrgency(a: FollowUp, b: FollowUp): number {
  return (
    (b.overdueDays ?? 0) - (a.overdueDays ?? 0) ||
    b.requestedDaysAgo - a.requestedDaysAgo
  );
}

export function getProgressLabel(person: FollowUp): string {
  if (person.progress.attended) {
    return `${stages.attended.label} ${person.progress.attended}`;
  }
  if (person.progress.invited) return `${stages.spokenTo.label} · waiting to attend`;
  if (person.progress.reachedOut) {
    return `${stages.reachedOut.label} · not yet spoken to`;
  }
  return stages.notContacted.label;
}

/** Second line under the current stage: when it last changed, and why. */
export function getStatusDetail(person: FollowUp): string {
  if (person.lastUpdatedOn) {
    return person.lastUpdateNote
      ? `Updated ${person.lastUpdatedOn} · ${person.lastUpdateNote}`
      : `Updated ${person.lastUpdatedOn}`;
  }
  if (
    person.progress.reachedOut ||
    person.progress.invited ||
    person.progress.attended
  ) {
    return "Date not recorded";
  }
  return `Waiting since ${person.requestedOn}`;
}

export function getRequestedAgo(person: FollowUp): string {
  return person.requestedDaysAgo === 1
    ? "Requested 1 day ago"
    : `Requested ${person.requestedDaysAgo} days ago`;
}

export function getRequestedLabel(person: FollowUp): string {
  return `${person.group} · ${getRequestedAgo(person).toLowerCase()}`;
}

export function getFirstOpenStep(
  person: FollowUp,
): "reachedOut" | "invited" | "attended" | null {
  if (!person.progress.reachedOut) return "reachedOut";
  if (!person.progress.invited) return "invited";
  if (!person.progress.attended) return "attended";
  return null;
}

/** Ticks or unticks a step on screen. Nothing is saved yet (DEV-13). */
export function toggleFollowUpStep(person: FollowUp, step: FollowUpStep): FollowUp {
  return {
    ...person,
    progress: { ...person.progress, [step]: person.progress[step] ? null : "Today" },
  };
}

/** Adds a note on screen. Nothing is saved yet (DEV-13). */
export function addFollowUpNote(person: FollowUp, note: string): FollowUp {
  return { ...person, notes: [...person.notes, note] };
}
