import type { ChurchEventListing } from "@vineme/shared";

export type Listing = Omit<
  ChurchEventListing,
  "last_published_at" | "last_published_by"
>;
export type Draft = Pick<
  Listing,
  "title" | "starts_at" | "venue" | "capacity" | "audience"
>;
export const listingColumns =
  "id,church_id,title,venue,starts_at,capacity,audience,is_published,revision";
// Only show known messages. Database errors can include submitted details.
export function listingErrorMessage(error: unknown, action: "load" | "save") {
  const code =
    error && typeof error === "object" && "code" in error ? error.code : null;
  switch (code) {
    case "PGRST205":
    case "PGRST204":
    case "42P01":
    case "42703":
      return "This database isn’t set up for Events yet. Ask the VineMe team to connect this dashboard to a database with Events enabled.";
    case "42501":
      return "You need permission to publish events for this church. Check that you’re signed in as its church administrator.";
    case "PGRST301":
    case "PGRST303":
      return "Your session is no longer valid. Sign in again to manage events.";
    case "PGRST116":
      return "This event changed or is no longer available. Go back to Events and reopen it.";
    case "23514":
      return "Check the event details. Changes must keep existing reservations valid.";
    default:
      return action === "load"
        ? "We couldn’t load your events. Check your connection and try again."
        : "We couldn’t confirm the save. Check your events before trying again to avoid creating a duplicate.";
  }
}

const timeZone = "Europe/London";
const local = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function ukFields(date: Date) {
  const parts = Object.fromEntries(
    local.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return {
    date: [parts.year, parts.month, parts.day].join("-"),
    time: [parts.hour, parts.minute].join(":"),
  };
}

export function when(start: string) {
  return (
    new Intl.DateTimeFormat("en-GB", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone,
    }).format(new Date(start)) + " (UK time)"
  );
}

// Round-trip both modern UK offsets. At clock changes a wall time can
// correspond to zero or two instants, neither of which we should guess.
function ukStart(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
    return null;
  const matches = ["+00:00", "+01:00"]
    .map((offset) => new Date(date + "T" + time + offset))
    .filter((start) => {
      if (!Number.isFinite(start.getTime())) return false;
      const fields = ukFields(start);
      return fields.date === date && fields.time === time;
    });
  return matches.length === 1 ? matches[0] : null;
}

export function parseDraft(fields: FormData, now = Date.now()): Draft | string {
  const field = (name: string) => String(fields.get(name) ?? "").trim();
  const title = field("title");
  const venue = field("venue");
  const start = ukStart(field("date"), field("time"));
  const audience = field("audience");
  const capacity = Number(field("capacity"));
  if (!title || title.length > 120)
    return "Enter an event name of up to 120 characters.";
  if (!start)
    return "Choose a valid UK date and time. Avoid the hour that repeats or disappears when the clocks change.";
  if (start.getTime() <= now) return "Choose a start time in the future.";
  if (!venue || venue.length > 240)
    return "Enter a venue of up to 240 characters.";
  if (!/^\d+$/.test(field("capacity")) || capacity < 1 || capacity > 2147483647)
    return "Enter a whole number of places greater than zero.";
  if (audience !== "church" && audience !== "public")
    return "Choose who can see this event.";
  return { title, venue, starts_at: start.toISOString(), capacity, audience };
}
