// Leaders who switched "Join requests" off in Communication & Security. They get
// no new-request notifications, so they get no reminders either (issue #262).
// A leader with no settings row has the default, which is on.
export async function fetchMutedLeaderIds(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: { from: (table: string) => any },
  leaderIds: string[],
): Promise<{
  mutedLeaderIds: Set<string>;
  error: { message: string } | null;
}> {
  const uniqueIds = [...new Set(leaderIds)];
  if (uniqueIds.length === 0) return { mutedLeaderIds: new Set(), error: null };

  const { data, error } = await supabaseAdmin
    .from("user_notification_settings")
    .select("user_id")
    .eq("join_requests", false)
    .in("user_id", uniqueIds);

  return {
    mutedLeaderIds: new Set(
      (data ?? []).map((row: { user_id: string }) => row.user_id),
    ),
    error,
  };
}
