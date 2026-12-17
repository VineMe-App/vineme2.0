import type { FollowUp } from "@/lib/dashboard/types";
import { stageTerm } from "@/lib/dashboard/terms";

const DAY_MS = 24 * 60 * 60 * 1000;

// en-CA formats as YYYY-MM-DD, so the calendar day can be compared as text.
const londonDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The calendar day in UK time, as YYYY-MM-DD. */
export function ukDay(at: string | number | Date): string {
  return londonDay.format(new Date(at));
}

/** Whole calendar days between two moments, counted in UK time. */
export function ukDaysBetween(
  from: string | number | Date,
  to: string | number | Date,
): number {
  const toUtc = (day: string) => {
    const [year, month, date] = day.split("-").map(Number);
    return Date.UTC(year, month - 1, date);
  };
  return Math.round((toUtc(ukDay(to)) - toUtc(ukDay(from))) / DAY_MS);
}

function ago(days: number): string {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/**
 * A card's plain phrase, as the glossary's "Card wording" sets out: what
 * happened and when, never days past a limit.
 */
export function getCardWording(
  person: Pick<FollowUp, "stage" | "requestedAt" | "stageAt" | "lastActionAt">,
  now: number | Date = Date.now(),
): string {
  const stage = person.stage ?? 0;

  if (stage <= 0) {
    const days = ukDaysBetween(person.requestedAt, now);
    if (days <= 0) return "Requested today";
    return `No contact in ${days} ${days === 1 ? "day" : "days"}`;
  }

  const label = stageTerm(stage).label;
  const updated =
    person.lastActionAt &&
    (!person.stageAt || ukDay(person.lastActionAt) > ukDay(person.stageAt))
      ? `updated ${ago(ukDaysBetween(person.lastActionAt, now))}`
      : null;

  if (!person.stageAt) {
    return updated
      ? `${label}, date not recorded, ${updated}`
      : `${label}, date not recorded`;
  }

  const phrase = `${label} ${ago(ukDaysBetween(person.stageAt, now))}`;
  return updated ? `${phrase}, ${updated}` : phrase;
}
