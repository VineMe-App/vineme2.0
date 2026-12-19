/**
 * The reasons a request can be archived for. The app defines them in
 * `apps/mobile/src/components/groups/ArchiveRequestModal.tsx` and saves the
 * chosen one as text in `group_membership_notes.reason`. Keep this list the
 * same: `__tests__/archive-reasons.test.ts` fails if they drift apart. Once
 * both apps use `@vineme/shared`, move the list there and delete this copy.
 */
export const ARCHIVE_REASONS = [
  "No longer interested",
  "Not contactable",
  "Group at capacity",
  "Not suitable for group",
] as const;

export type ArchiveReason = (typeof ARCHIVE_REASONS)[number];
