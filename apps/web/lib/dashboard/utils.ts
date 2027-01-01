import { requestStatusTerm, requestStatuses, stageTerm } from "@/lib/dashboard/terms";

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Every leader: "Led by Sam", "Led by Sam, Alex and Jo", or "No leader yet". */
export function ledByLabel(leaders: string[]): string {
  if (leaders.length === 0) return "No leader yet";
  const last = leaders[leaders.length - 1];
  const others = leaders.slice(0, -1);
  return `Led by ${others.length ? `${others.join(", ")} and ${last}` : last}`;
}

/** Whether more or fewer people are waiting than when the week began. */
export function waitingChangeLabel(newRequests: number, resolved: number): string {
  const change = newRequests - resolved;
  if (change === 0) return "Same number waiting as on Monday";
  return `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} waiting than on Monday`;
}

/** A request's status in glossary words: "Pending · Spoken to", "Added", "Left" or "Archived". */
export function requestStatusLabel(status: string, stage: number | null): string {
  if (status === "pending") {
    return `${requestStatuses.pending.label} · ${stageTerm(stage).label}`;
  }
  return requestStatusTerm(status)?.label ?? status;
}
