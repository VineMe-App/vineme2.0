import type { AdminContextValue } from "@/lib/dashboard/admin-context";
import type { ArchiveReason } from "@/lib/dashboard/archive-reasons";
import type { FollowUp } from "@/lib/dashboard/types";

/** The longest note the app and the database take. */
export const MAX_NOTE_LENGTH = 500;

/** A change that needs confirming, because it's made on the leader's behalf. */
export type FollowUpChange =
  | { type: "stage"; toStage: number }
  | { type: "add" }
  | { type: "archive"; reason: ArchiveReason };

/** Why a change didn't save, in words to show on screen. */
export class FollowUpSaveError extends Error {
  constructor(
    public readonly title: string,
    message: string,
    /** What's on screen is out of date, so load it again. */
    public readonly isOutOfDate = false,
  ) {
    super(message);
    this.name = "FollowUpSaveError";
  }
}

function toSaveError(error: { code?: string }): FollowUpSaveError {
  switch (error.code) {
    // The functions reach each database when their migration does.
    case "PGRST202":
      return new FollowUpSaveError(
        "Saving isn’t available here yet",
        "Update this request in the app for now.",
      );
    case "PT409":
      return new FollowUpSaveError(
        "This request has just changed",
        "Someone else updated it, so nothing was saved. Check where it is now, then try again.",
        true,
      );
    case "42501":
      return new FollowUpSaveError(
        "You can’t update this request",
        "You can only update requests to groups in your own church.",
      );
    default:
      return new FollowUpSaveError(
        "We could not save that",
        "Check your connection and try again.",
      );
  }
}

async function call(
  admin: AdminContextValue,
  name: string,
  args: Record<string, unknown>,
) {
  const { error } = await admin.supabase.rpc(name, args);
  if (error) throw toSaveError(error);
}

/**
 * Saves a change as the signed-in admin. Each database function saves the
 * change and its history note together, and checks the admin's church.
 */
export function saveFollowUpChange(
  admin: AdminContextValue,
  person: Pick<FollowUp, "id" | "stage">,
  change: FollowUpChange,
  note: string,
): Promise<void> {
  const args = { p_request_id: person.id, p_note: note.trim() || null };
  switch (change.type) {
    case "stage":
      return call(admin, "set_join_request_stage", {
        ...args,
        p_from_stage: person.stage ?? 0,
        p_to_stage: change.toStage,
      });
    case "add":
      return call(admin, "add_join_request_to_group", args);
    case "archive":
      return call(admin, "archive_join_request", {
        ...args,
        p_reason: change.reason,
      });
  }
}

/** Saves a clergy note. `spokenTo` restarts the follow-up clock. */
export function saveClergyNote(
  admin: AdminContextValue,
  requestId: string,
  note: string,
  spokenTo: boolean,
): Promise<void> {
  return call(admin, "add_clergy_note", {
    p_request_id: requestId,
    p_note: note.trim(),
    p_spoken_to: spokenTo,
  });
}
