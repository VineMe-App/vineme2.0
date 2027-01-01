import type { AdminContextValue } from "@/lib/dashboard/admin-context";
import type {
  FollowUp,
  FollowUpHistoryEntry,
  FollowUpState,
  FollowUpStep,
  FurthestStage,
  Group,
  Member,
  MemberHistory,
  MemberNote,
  MemberRequest,
  PersonOutcome,
  OverviewData,
  PendingRequestChartItem,
  InsightsGroup,
  InsightsPerson,
  InsightsRequest,
  InsightsData,
  InTimeResult,
} from "@/lib/dashboard/types";
import {
  compareByAttention,
  getFollowUpCounts,
} from "@/lib/dashboard/follow-up-utils";
import { startOfPeriod } from "@/lib/dashboard/insights-filters";
import { outcomes, people, stageTerm } from "@/lib/dashboard/terms";

const DAY_MS = 864e5;

type Maybe<T> = T | T[] | null | undefined;

const one = <T,>(value: Maybe<T>): T | null =>
  (Array.isArray(value) ? value[0] : value) ?? null;

function formatDay(timestamp: string) {
  return new Date(timestamp).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

function formatMonthYear(timestamp: string) {
  return new Date(timestamp).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
}

function daysSince(timestamp: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / DAY_MS));
}

function mapCoordinate(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function check(...results: { error: unknown }[]) {
  const failed = results.find((result) => result.error);
  if (failed) throw failed.error;
}

/** Rows per request when a query loads everything. */
const BATCH = 1000;

/** Maximum concurrent follow-up page requests per `fetchAllRows` call. */
const MAX_PAGE_CONCURRENCY = 4;

/**
 * Every row a query matches, fetched in batches, so nothing is cut off by a
 * row limit (Supabase's own cap included). `page` must ask for an exact count
 * when `includeCount` is true (first batch only) and keep a stable order.
 */
export async function fetchAllRows<T>(
  page: (
    from: number,
    to: number,
    includeCount: boolean,
  ) => PromiseLike<{
    data: unknown[] | null;
    error: unknown;
    count?: number | null;
  }>,
): Promise<T[]> {
  const first = await page(0, BATCH - 1, true);
  check(first);
  const firstData = (first.data ?? []) as T[];
  if (firstData.length === 0) return [];

  if (first.count != null) {
    const total = first.count;
    if (firstData.length >= total) return firstData;

    // Derive stride from the actual first-page size so a lower PostgREST
    // max_rows cap never skips rows.
    const stride = firstData.length;
    const ranges: [number, number][] = [];
    for (let from = stride; from < total; from += stride) {
      ranges.push([from, from + stride - 1]);
    }

    const pages: T[][] = new Array(ranges.length);
    let nextIndex = 0;
    let failed = false;
    const workerCount = Math.min(MAX_PAGE_CONCURRENCY, ranges.length);
    const workers = Array.from({ length: workerCount }, async () => {
      while (!failed && nextIndex < ranges.length) {
        const index = nextIndex++;
        const [from, to] = ranges[index];
        try {
          const result = await page(from, to, false);
          check(result);
          pages[index] = (result.data ?? []) as T[];
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    });
    await Promise.all(workers);

    const rows: T[] = [...firstData];
    for (const batch of pages) {
      rows.push(...batch);
    }
    return rows;
  }

  // Without a count, continue sequentially while batches come back full.
  const rows: T[] = [...firstData];
  if (firstData.length < BATCH) return rows;
  while (true) {
    const result = await page(rows.length, rows.length + BATCH - 1, false);
    check(result);
    const data = (result.data ?? []) as T[];
    if (data.length === 0) break;
    rows.push(...data);
    if (data.length < BATCH) break;
  }
  return rows;
}

/**
 * Limits a query on `dashboard_people` or `dashboard_requests` to the church
 * and service the dashboard is showing. Both views already limit a church
 * admin to their own church and service; this keeps the page's own scope
 * explicit, so a switched-to church never shows another church's numbers.
 */
function inScope<Q>(
  query: Q,
  { churchId, serviceId }: Pick<AdminContextValue, "churchId" | "serviceId">,
): Q {
  // Typed loosely: a structural constraint on Supabase's builder is too deep for tsc.
  type Filterable = { eq(column: string, value: string): Filterable };
  const church = (query as unknown as Filterable).eq("church_id", churchId);
  return (serviceId ? church.eq("service_id", serviceId) : church) as unknown as Q;
}

/** A `dashboard_people` row (DATA-2): one per member. */
type PersonRow = {
  person_id: string;
  person_name: string | null;
  person_avatar_url: string | null;
  signed_up_at: string;
  is_new: boolean;
  newcomer: boolean;
  is_admin: boolean;
  is_leader: boolean;
  role: "admin" | "leader" | "newcomer" | "existing_member";
  outcome: PersonOutcome;
  furthest_stage: FurthestStage;
  requests: number;
  pending_requests: number;
  needs_attention_requests: number;
  needs_help: boolean;
  /** Missing until the view's `current_groups` migration (#593) has run. */
  current_groups?: string[];
};

const personColumns =
  "person_id, person_name, person_avatar_url, signed_up_at, is_new, newcomer, is_admin, is_leader, role, outcome, furthest_stage, requests, pending_requests, needs_attention_requests, needs_help";

const personColumnsWithGroups = `${personColumns}, current_groups`;

const roleLabels: Record<PersonRow["role"], string> = {
  admin: people.admin.label,
  leader: people.leader.label,
  newcomer: people.newcomer.label,
  existing_member: people.existingMember.label,
};

/** A `dashboard_requests` row (DATA-1): one per request. */
type RequestRow = {
  request_id: string;
  person_id: string;
  person_name: string | null;
  person_avatar_url: string | null;
  group_id: string;
  group_title: string;
  leaders: { id: string; name: string | null; avatar_url: string | null }[];
  role: string;
  status: string;
  stage: number | null;
  requested_at: string;
  reached_out_at: string | null;
  spoken_to_at: string | null;
  attended_at: string | null;
  last_action_at: string | null;
  limit_days: number | null;
  days_until_due: number | null;
  follow_up: FollowUpState | null;
};

/** The outcome's label, shown on Members and Overview. */
export function outcomeLabel(outcome: PersonOutcome): string {
  if (outcome === "connected") return outcomes.connected.label;
  if (outcome === "not_yet_connected") return outcomes.notYetConnected.label;
  if (outcome === "archived") return outcomes.archived.label;
  if (outcome === "no_requests") return outcomes.noRequests.label;
  return "Check data";
}

function toMember(person: PersonRow): Member {
  return {
    id: person.person_id,
    name: person.person_name || "Unnamed",
    avatarUrl: person.person_avatar_url || null,
    role: roleLabels[person.role] ?? people.existingMember.label,
    status: outcomeLabel(person.outcome),
    outcome: person.outcome,
    furthestStage: person.furthest_stage,
    requestCount: person.requests,
    pendingRequests: person.pending_requests,
    needsAttentionCount: person.needs_attention_requests,
    needsHelp: person.needs_help,
    groups: person.current_groups ?? null,
    joined: formatMonthYear(person.signed_up_at),
    joinedAt: person.signed_up_at,
    joinedOn: new Date(person.signed_up_at).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    isNew: person.is_new,
    isNewcomer: person.newcomer,
  };
}

/** Postgres "column does not exist": the view hasn't been updated yet. */
function isMissingColumn(error: unknown) {
  return (error as { code?: string } | null)?.code === "42703";
}

/**
 * Every member, newest first, from `dashboard_people`: everyone at this church
 * and service, test accounts excluded (see Member and Test account in
 * docs/dashboard/glossary.md). Loads them all, so search and counts on the
 * page cover everyone.
 */
export async function fetchMembers(admin: AdminContextValue): Promise<Member[]> {
  const load = (columns: string) =>
    fetchAllRows<PersonRow>((from, to, includeCount) =>
      inScope(
        admin.supabase
          .from("dashboard_people")
          .select(columns, includeCount ? { count: "exact" } : undefined),
        admin,
      )
        .order("signed_up_at", { ascending: false })
        .order("person_id", { ascending: true })
        .range(from, to),
    );

  const rows = await load(personColumnsWithGroups).catch((error) => {
    // The website can go live before the migration does. Show everyone without
    // their groups until then, rather than no one.
    if (!isMissingColumn(error)) throw error;
    return load(personColumns);
  });
  return rows.map(toMember);
}

/**
 * One person, by user ID, for the member drawer. Their groups are null: the
 * drawer lists those from their history.
 */
export async function fetchMember(
  admin: AdminContextValue,
  userId: string,
): Promise<Member | null> {
  const result = await inScope(
    admin.supabase.from("dashboard_people").select(personColumns),
    admin,
  )
    .eq("person_id", userId)
    .maybeSingle();
  check(result);
  return result.data ? toMember(result.data as unknown as PersonRow) : null;
}

/**
 * One person's bio, or "" without one. Loaded when the member drawer opens, so
 * the browser never holds bios for people the admin hasn't opened.
 */
export async function fetchMemberBio(
  { supabase, churchId }: AdminContextValue,
  userId: string,
): Promise<string> {
  const result = await supabase
    .from("users")
    .select("bio")
    .eq("id", userId)
    .eq("church_id", churchId)
    .maybeSingle();
  check(result);
  return result.data?.bio?.trim() ?? "";
}

type MemberRequestRow = {
  request_id: string;
  person_name: string | null;
  group_title: string;
  group_status: string;
  role: string;
  status: string;
  stage: number | null;
  requested_at: string;
  reached_out_at: string | null;
  spoken_to_at: string | null;
  attended_at: string | null;
  last_action_at: string | null;
  follow_up: FollowUpState | null;
  archived_at: string | null;
  archive_reason: string | null;
};

/**
 * Every request one person has made, in any status (closed groups included),
 * from `dashboard_requests`, and every note on them, newest first. Loaded
 * when the member drawer opens.
 */
export async function fetchMemberHistory(
  admin: AdminContextValue,
  personId: string,
): Promise<MemberHistory> {
  const requestsResult = await inScope(
    admin.supabase
      .from("dashboard_requests")
      .select(
        "request_id, person_name, group_title, group_status, role, status, stage, requested_at, reached_out_at, spoken_to_at, attended_at, last_action_at, follow_up, archived_at, archive_reason",
      ),
    admin,
  )
    .eq("person_id", personId)
    .order("requested_at", { ascending: false });
  check(requestsResult);
  const rows = (requestsResult.data ?? []) as unknown as MemberRequestRow[];

  const requests: MemberRequest[] = rows.map((row) => {
    const stage = row.stage ?? 0;
    return {
      id: row.request_id,
      group: row.group_title,
      groupClosed: row.group_status === "closed",
      role: row.role,
      status: row.status,
      stage,
      requestedAt: row.requested_at,
      stageAt:
        [null, row.reached_out_at, row.spoken_to_at, row.attended_at][stage] ?? null,
      lastActionAt: row.last_action_at,
      followUp: row.follow_up,
      archivedAt: row.archived_at,
      archiveReason: row.archive_reason,
    };
  });

  if (requests.length === 0) return { requests, notes: [] };

  const groupOf = new Map(requests.map((request) => [request.id, request.group]));
  const noteRows = await withNoteColumns(async (columns) => {
    const result = await admin.supabase
      .from("group_membership_notes")
      .select(columns)
      .in("membership_id", [...groupOf.keys()])
      .order("created_at", { ascending: false });
    check(result);
    return (result.data ?? []) as unknown as NoteRow[];
  });

  const notes = noteRows
    .map((note): MemberNote | null => {
      const entry = historyEntry(note, rows[0].person_name);
      return entry
        ? { ...entry, group: groupOf.get(note.membership_id) ?? "Unknown group" }
        : null;
    })
    .filter((note): note is MemberNote => note !== null);

  return { requests, notes };
}

/** How many people the Overview's "Most open requests" table lists. */
const MOST_OPEN = 5;

type OverviewPersonRow = Pick<
  PersonRow,
  "person_id" | "signed_up_at" | "needs_help"
>;

type OverviewRequestRow = Pick<RequestRow, "status" | "follow_up"> & {
  requested_at: string;
  added_at: string | null;
  archived_at: string | null;
};

/**
 * The Overview's numbers. Reads each view as few times as it can and counts
 * the rows here: one query per number overloaded the database until some
 * timed out (#613).
 */
export async function fetchOverview(
  admin: AdminContextValue,
): Promise<OverviewData> {
  const { supabase, churchId } = admin;
  const monday = startOfPeriod(new Date(), "week");
  const since = monday.toISOString();

  const [people, requests, groups, mostOpen] = await Promise.all([
    fetchAllRows<OverviewPersonRow>((from, to, includeCount) =>
      inScope(
        supabase
          .from("dashboard_people")
          .select(
            "person_id, signed_up_at, needs_help",
            includeCount ? { count: "exact" } : undefined,
          ),
        admin,
      )
        .order("person_id", { ascending: true })
        .range(from, to),
    ),
    // Only requests that are pending or changed this week, not the history.
    fetchAllRows<OverviewRequestRow>((from, to, includeCount) =>
      inScope(
        supabase
          .from("dashboard_requests")
          .select(
            "request_id, status, follow_up, requested_at, added_at, archived_at",
            includeCount ? { count: "exact" } : undefined,
          ),
        admin,
      )
        .or(
          `status.eq.pending,requested_at.gte.${since},added_at.gte.${since},archived_at.gte.${since}`,
        )
        .order("request_id", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<{ at_capacity: boolean | null }>((from, to, includeCount) =>
      supabase
        .from("groups")
        .select("id, at_capacity", includeCount ? { count: "exact" } : undefined)
        .eq("church_id", churchId)
        .eq("status", "approved")
        .order("id", { ascending: true })
        .range(from, to),
    ),
    inScope(supabase.from("dashboard_people").select(personColumns), admin)
      .gt("pending_requests", 0)
      .order("pending_requests", { ascending: false })
      .order("needs_attention_requests", { ascending: false })
      .order("person_name", { ascending: true })
      .order("person_id", { ascending: true })
      .limit(MOST_OPEN),
  ]);
  check(mostOpen);

  const rows = (mostOpen.data ?? []) as unknown as PersonRow[];

  const isThisWeek = (timestamp: string | null) =>
    timestamp !== null && new Date(timestamp) >= monday;

  return {
    totalPeople: people.length,
    needsHelp: people.filter((row) => row.needs_help).length,
    pendingRequests: requests.filter((row) => row.status === "pending").length,
    needAttention: requests.filter((row) => row.follow_up === "needs_attention")
      .length,
    groups: groups.length,
    groupsAtCapacity: groups.filter((row) => row.at_capacity).length,
    thisWeek: {
      newRequests: requests.filter((row) => isThisWeek(row.requested_at)).length,
      // Resolved is added or archived; Attended is still pending.
      resolved: requests.filter(
        (row) => isThisWeek(row.added_at) || isThisWeek(row.archived_at),
      ).length,
      signUps: people.filter((row) => isThisWeek(row.signed_up_at)).length,
    },
    mostOpen: rows.map(toMember),
  };
}

type GroupRequestRow = Pick<
  RequestRow,
  | "request_id"
  | "person_id"
  | "group_id"
  | "person_name"
  | "person_avatar_url"
  | "role"
  | "status"
  | "stage"
  | "follow_up"
>;

/**
 * Pending and added requests by group, from `dashboard_requests`. Group
 * member counts and pending counts come from here on every page.
 */
async function fetchGroupRequests(
  admin: AdminContextValue,
): Promise<Map<string, GroupRequestRow[]>> {
  const rows = await fetchAllRows<GroupRequestRow>(
    (from, to, includeCount) =>
      inScope(
        admin.supabase
          .from("dashboard_requests")
          .select(
            "request_id, person_id, group_id, person_name, person_avatar_url, role, status, stage, follow_up",
            includeCount ? { count: "exact" } : undefined,
          ),
        admin,
      )
        .in("status", ["active", "pending"])
        .order("request_id", { ascending: true })
        .range(from, to),
  );
  const byGroup = new Map<string, GroupRequestRow[]>();
  for (const row of rows) {
    byGroup.set(row.group_id, [...(byGroup.get(row.group_id) ?? []), row]);
  }
  return byGroup;
}

type GroupRow = {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  whatsapp_link: string | null;
  meeting_day: string | null;
  meeting_time: string | null;
  at_capacity: boolean;
  status: "approved" | "closed";
  location: {
    name?: string;
    address?: string;
    coordinates?: {
      latitude?: number | string | null;
      longitude?: number | string | null;
    };
  } | null;
  group_memberships: {
    user_id: string;
    member: Maybe<{
      name: string | null;
      first_name: string | null;
      avatar_url: string | null;
    }>;
  }[];
};

export async function fetchGroups(admin: AdminContextValue): Promise<Group[]> {
  const [result, requestsByGroup] = await Promise.all([
    admin.supabase
      .from("groups")
      .select(
        "id, title, description, image_url, whatsapp_link, meeting_day, meeting_time, at_capacity, status, location, group_memberships(user_id, member:users!group_memberships_user_id_fkey(name, first_name, avatar_url))",
      )
      .eq("church_id", admin.churchId)
      .in("status", ["approved", "closed"])
      .eq("group_memberships.status", "active")
      .eq("group_memberships.role", "leader")
      .order("title", { ascending: true }),
    fetchGroupRequests(admin),
  ]);
  check(result);

  return ((result.data ?? []) as unknown as GroupRow[])
    .map((group) => {
      const leaders = (group.group_memberships ?? [])
        .map((m) => {
          const name = one(m.member)?.name || "Unnamed";
          return {
            id: m.user_id,
            name,
            firstName: one(m.member)?.first_name?.trim() || name,
            avatarUrl: one(m.member)?.avatar_url || null,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      const requests = requestsByGroup.get(group.id) ?? [];
      const pending = requests.filter((m) => m.status === "pending");
      const time = group.meeting_time?.slice(0, 5);

      return {
        id: group.id,
        name: group.title,
        description: group.description?.trim() ?? "",
        imageUrl: group.image_url || null,
        whatsappLink: group.whatsapp_link || null,
        address: group.location?.address ?? "",
        people: requests
          .map((m) => ({
            id: m.request_id,
            userId: m.person_id,
            name: m.person_name || "Unnamed",
            avatarUrl: m.person_avatar_url || null,
            role: m.role,
            status: m.status,
            stage: m.stage ?? 0,
            followUp: m.status === "pending" ? m.follow_up : null,
          }))
          .sort(
            (a, b) =>
              Number(b.role === "leader") - Number(a.role === "leader") ||
              Number(a.status === "pending") - Number(b.status === "pending") ||
              (a.status === "pending" ? a.stage - b.stage : 0) ||
              a.name.localeCompare(b.name),
          ),
        area: group.location?.name ?? group.location?.address ?? "No location",
        meets:
          [group.meeting_day ? `${group.meeting_day}s` : null, time]
            .filter(Boolean)
            .join(", ") || "Meeting time not set",
        leaders,
        members: requests.filter((m) => m.status === "active").length,
        atCapacity: group.at_capacity,
        status: group.status,
        pendingRequests: pending.length,
        followUpCounts: getFollowUpCounts(
          pending.map((m) => ({ followUp: m.follow_up })),
        ),
        latitude: mapCoordinate(group.location?.coordinates?.latitude),
        longitude: mapCoordinate(group.location?.coordinates?.longitude),
      };
    })
    .sort((a, b) => compareByAttention(attentionOrder(a), attentionOrder(b)));
}

function attentionOrder(group: Group) {
  return {
    name: group.name,
    pending: group.pendingRequests,
    needAttention:
      group.followUpCounts.find(({ state }) => state === "needs_attention")
        ?.count ?? 0,
  };
}

/** Max membership UUIDs per PostgREST `.in()` filter to stay well under URL limits. */
export const NOTES_MEMBERSHIP_CHUNK_SIZE = 100;

/** Every note type the drawer's history shows. */
const FOLLOW_UP_NOTE_TYPES = [
  "manual",
  "journey_status_change",
  "request_approved",
  "request_archived",
  "member_left",
  "role_change",
  "clergy_note",
] as const;

const followUpRequestColumns =
  "request_id, person_id, person_name, person_avatar_url, group_id, group_title, leaders, role, status, stage, requested_at, reached_out_at, spoken_to_at, attended_at, last_action_at, limit_days, days_until_due, follow_up";

const pendingChartRequestColumns =
  "request_id, group_title, stage, reached_out_at, spoken_to_at, attended_at, follow_up";

const noteBaseColumns =
  "membership_id, note_type, note_text, previous_journey_status, new_journey_status, new_role, reason, created_at, creator:users!group_membership_notes_created_by_user_id_fkey(name)";

const noteColumns = `${noteBaseColumns}, spoken_to, acted_as`;

/**
 * Reads notes with who they acted as and the "spoken to them" tick, or without
 * where the database doesn't have those columns yet.
 */
async function withNoteColumns<T>(
  load: (columns: string) => Promise<T>,
): Promise<T> {
  try {
    return await load(noteColumns);
  } catch (error) {
    if (!isMissingColumn(error)) throw error;
    return load(noteBaseColumns);
  }
}

type PendingChartRequestRow = Pick<
  RequestRow,
  | "request_id"
  | "group_title"
  | "stage"
  | "reached_out_at"
  | "spoken_to_at"
  | "attended_at"
  | "follow_up"
>;

type NoteRow = {
  membership_id: string;
  note_type: string;
  note_text: string | null;
  previous_journey_status: number | null;
  new_journey_status: number | null;
  new_role: string | null;
  reason: string | null;
  created_at: string;
  creator: Maybe<{ name: string | null }>;
  spoken_to?: boolean;
  acted_as?: string | null;
};

/** Text the app and `set_join_request_stage` write for a stage change. It repeats the heading. */
const AUTOMATIC_STAGE_TEXT = new Set([
  "Reached out",
  "Spoken to",
  "Attended Group",
  "Reset to not contacted",
  "Reset to reached out",
  "Reset to spoken to",
]);

/** What `add_clergy_note` saves when the tick has no note with it. */
const SPOKEN_TO_ONLY = "Spoke to them";

/** One recorded note as a history line, or null for types the drawer doesn't show. */
function historyEntry(
  note: NoteRow,
  personName: string | null,
): FollowUpHistoryEntry | null {
  const entry = describeNote(note, personName);
  return entry && note.acted_as === "admin"
    ? { ...entry, byClergy: true }
    : entry;
}

function describeNote(
  note: NoteRow,
  personName: string | null,
): FollowUpHistoryEntry | null {
  const by = one(note.creator)?.name?.trim() || undefined;
  const at = note.created_at;
  const detail = note.note_text || undefined;

  switch (note.note_type) {
    case "journey_status_change": {
      const to = stageTerm(note.new_journey_status).label;
      const back =
        (note.new_journey_status ?? 0) < (note.previous_journey_status ?? 0);
      return {
        at,
        by,
        kind: "stage",
        stage: note.new_journey_status ?? 0,
        text: back ? `Moved back to ${to}` : to,
        detail: detail && !AUTOMATIC_STAGE_TEXT.has(detail) ? detail : undefined,
      };
    }
    case "manual":
      return note.note_text ? { at, by, kind: "note", text: note.note_text } : null;
    case "clergy_note":
      return {
        at,
        by,
        kind: "note",
        title: note.spoken_to
          ? `Spoke to ${personName?.trim() || "them"}`
          : "Clergy note",
        text:
          note.spoken_to && note.note_text === SPOKEN_TO_ONLY
            ? ""
            : (note.note_text ?? ""),
      };
    case "request_archived":
      return {
        at,
        by,
        kind: "status",
        result: "archived",
        text: note.reason ? `Archived (${note.reason})` : "Archived",
        detail,
      };
    case "request_approved":
      return { at, by, kind: "status", result: "added", text: "Added to the group" };
    case "member_left":
      return { at, by, kind: "status", result: "left", text: "Left the group" };
    case "role_change":
      return note.new_role
        ? { at, by, kind: "status", text: `Role changed to ${note.new_role}` }
        : null;
    default:
      return note.note_text ? { at, by, kind: "note", text: note.note_text } : null;
  }
}

/** Which time limit a pending request is measured against, in words. */
function dueReason(stage: number, limitDays: number | null): string | undefined {
  if (limitDays == null) return undefined;
  if (stage <= 0) return `Reach out within ${limitDays} days of the request`;
  if (stage === 3) {
    return `Add them to the group within ${limitDays} days of the last action`;
  }
  return `Follow up within ${limitDays} days of the last action`;
}

function buildProgress(
  row: Pick<
    RequestRow,
    "stage" | "reached_out_at" | "spoken_to_at" | "attended_at"
  >,
): Record<FollowUpStep, string | null> {
  const stage = row.stage ?? 0;
  const stageDate = (at: string | null) => (at ? formatDay(at) : "earlier");
  return {
    reachedOut: stage >= 1 ? stageDate(row.reached_out_at) : null,
    invited: stage >= 2 ? stageDate(row.spoken_to_at) : null,
    attended: stage >= 3 ? stageDate(row.attended_at) : null,
  };
}

function toFollowUp(row: RequestRow, notes: NoteRow[], now: number): FollowUp {
  // Only notes from this request, not an earlier one on the same row.
  const history = notes.filter((note) => note.created_at >= row.requested_at);
  const stage = row.stage ?? 0;
  const lastJourneyNote = history
    .filter((note) => note.note_type === "journey_status_change")
    .at(-1);
  const needsAttention = row.follow_up === "needs_attention";
  const leaderNames = (row.leaders ?? [])
    .map((leader) => leader.name)
    .filter((name): name is string => Boolean(name));

  return {
    id: row.request_id,
    userId: row.person_id,
    name: row.person_name || "Unnamed",
    avatarUrl: row.person_avatar_url || null,
    group: row.group_title,
    groupId: row.group_id,
    leader: leaderNames.join(" & ") || "No leader yet",
    leaders: (row.leaders ?? [])
      .filter((leader) => leader.name)
      .map((leader) => ({ id: leader.id, name: leader.name as string })),
    stage,
    stageAt:
      [null, row.reached_out_at, row.spoken_to_at, row.attended_at][stage] ??
      null,
    lastActionAt: row.last_action_at,
    history: [
      {
        at: row.requested_at,
        kind: "requested" as const,
        stage: 0,
        text: "Requested to join",
      },
      ...history
        .map((note) => historyEntry(note, row.person_name))
        .filter((entry): entry is FollowUpHistoryEntry => entry !== null),
    ],
    requestedOn: formatDay(row.requested_at),
    requestedAt: row.requested_at,
    requestedDaysAgo: daysSince(row.requested_at, now),
    followUp: row.follow_up ?? "needs_first_contact",
    overdueDays:
      needsAttention && row.days_until_due != null
        ? Math.max(1, -row.days_until_due)
        : undefined,
    dueInDays:
      !needsAttention && row.days_until_due != null
        ? Math.max(0, row.days_until_due)
        : undefined,
    dueReason: dueReason(stage, row.limit_days),
    phone: "",
    progress: buildProgress(row),
    lastUpdatedOn: lastJourneyNote
      ? formatDay(lastJourneyNote.created_at)
      : undefined,
    lastUpdateNote: lastJourneyNote?.note_text ?? undefined,
  };
}

/**
 * Minimal pending request fields for the Overview chart, from
 * `dashboard_requests` only (no notes query).
 */
export async function fetchPendingRequestsForChart(
  admin: AdminContextValue,
): Promise<PendingRequestChartItem[]> {
  const rows = await fetchAllRows<PendingChartRequestRow>(
    (from, to, includeCount) =>
      inScope(
        admin.supabase
          .from("dashboard_requests")
          .select(
            pendingChartRequestColumns,
            includeCount ? { count: "exact" } : undefined,
          ),
        admin,
      )
        .eq("status", "pending")
        .order("request_id", { ascending: true })
        .range(from, to),
  );

  return rows.map((row) => ({
    group: row.group_title,
    followUp: row.follow_up ?? "needs_first_contact",
    progress: buildProgress(row),
  }));
}

/**
 * One pending request by ID, from `dashboard_requests`, with only the notes
 * belonging to that `membership_id` since `requested_at`.
 */
export async function fetchFollowUpById(
  admin: AdminContextValue,
  requestId: string,
): Promise<FollowUp | null> {
  const { supabase, churchId } = admin;
  const result = await inScope(
    supabase.from("dashboard_requests").select(followUpRequestColumns),
    admin,
  )
    .eq("request_id", requestId)
    .eq("status", "pending")
    .maybeSingle();
  check(result);
  if (!result.data) return null;

  const row = result.data as unknown as RequestRow;
  const notes = await withNoteColumns((columns) =>
    fetchAllRows<NoteRow>((from, to, includeCount) =>
      supabase
        .from("group_membership_notes")
        .select(
          `${columns}, groups!inner(church_id)`,
          includeCount ? { count: "exact" } : undefined,
        )
        .eq("groups.church_id", churchId)
        .eq("membership_id", requestId)
        .in("note_type", [...FOLLOW_UP_NOTE_TYPES])
        .gte("created_at", row.requested_at)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
  );

  return toFollowUp(row, notes, Date.now());
}

/**
 * Every pending request, from `dashboard_requests`, with its stage dates,
 * follow-up state and full history. Notes are fetched only for pending
 * membership IDs in bounded chunks.
 */
export async function fetchFollowUps(
  admin: AdminContextValue,
): Promise<FollowUp[]> {
  const { supabase, churchId } = admin;
  const requests = await fetchAllRows<RequestRow>((from, to, includeCount) =>
    inScope(
      supabase
        .from("dashboard_requests")
        .select(
          followUpRequestColumns,
          includeCount ? { count: "exact" } : undefined,
        ),
      admin,
    )
      .eq("status", "pending")
      .order("requested_at", { ascending: true })
      .order("request_id", { ascending: true })
      .range(from, to),
  );

  if (requests.length === 0) return [];

  let minRequestedAt = requests[0].requested_at;
  let minRequestedMs = new Date(minRequestedAt).getTime();
  for (let i = 1; i < requests.length; i += 1) {
    const candidate = requests[i].requested_at;
    const candidateMs = new Date(candidate).getTime();
    if (candidateMs < minRequestedMs) {
      minRequestedAt = candidate;
      minRequestedMs = candidateMs;
    }
  }

  const membershipIds = [...new Set(requests.map((row) => row.request_id))];
  const chunks: string[][] = [];
  for (let i = 0; i < membershipIds.length; i += NOTES_MEMBERSHIP_CHUNK_SIZE) {
    chunks.push(membershipIds.slice(i, i + NOTES_MEMBERSHIP_CHUNK_SIZE));
  }

  const noteChunks = await withNoteColumns((columns) =>
    Promise.all(
      chunks.map((chunk) =>
        fetchAllRows<NoteRow>((from, to, includeCount) =>
          supabase
            .from("group_membership_notes")
            .select(
              `${columns}, groups!inner(church_id)`,
              includeCount ? { count: "exact" } : undefined,
            )
            .eq("groups.church_id", churchId)
            .in("membership_id", chunk)
            .in("note_type", [...FOLLOW_UP_NOTE_TYPES])
            .gte("created_at", minRequestedAt)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to),
        ),
      ),
    ),
  );

  const notesByMembership = new Map<string, NoteRow[]>();
  for (const note of noteChunks.flat()) {
    const list = notesByMembership.get(note.membership_id) ?? [];
    list.push(note);
    notesByMembership.set(note.membership_id, list);
  }

  const now = Date.now();
  return requests.map((row) =>
    toFollowUp(row, notesByMembership.get(row.request_id) ?? [], now),
  );
}

/**
 * Churches this admin may switch between. A church admin belongs to one
 * church (`users.church_id`); only a superadmin can see them all. Extend this
 * one function if admins are ever linked to several churches.
 */
export async function fetchAccessibleChurches(
  { supabase }: Pick<AdminContextValue, "supabase">,
  home: { id: string; name: string },
  roles: string[],
): Promise<{ id: string; name: string }[]> {
  if (!roles.includes("superadmin")) return [home];

  const { data, error } = await supabase
    .from("churches")
    .select("id, name")
    .order("name", { ascending: true });
  if (error || !data?.some((church) => church.id === home.id)) return [home];
  return data as { id: string; name: string }[];
}

/** Phone number for a person, via the admin-only contact function. */
export async function fetchContactPhone(
  { supabase }: AdminContextValue,
  userId: string,
): Promise<string> {
  const { data, error } = await supabase.rpc("get_user_contact_admin", {
    target_user_id: userId,
  });
  if (error) throw error;
  return (data as { phone?: string | null } | null)?.phone ?? "";
}

type InsightsPersonRow = Pick<
  PersonRow,
  "person_id" | "signed_up_at" | "newcomer" | "outcome"
> & {
  furthest_stage: InsightsPerson["furthestStage"];
  plugged_in: boolean;
};

type InsightsRequestRow = {
  request_id: string;
  group_id: string;
  newcomer: boolean | null;
  status: string;
  requested_at: string;
  archived_at: string | null;
  archive_reason: string | null;
  follow_up: FollowUpState | null;
};

/** The followed up in time columns on `dashboard_requests` (INS-4). */
type InTimeColumns = {
  reached_out_on: string | null;
  spoken_to_on: string | null;
  attended_on: string | null;
  reached_out_in_time: InTimeResult;
  spoken_to_in_time: InTimeResult;
  attended_in_time: InTimeResult;
};

type InsightsRequestWithInTimeRow = InsightsRequestRow & Partial<InTimeColumns>;

const insightsRequestBaseColumns =
  "request_id, group_id, newcomer, status, requested_at, archived_at, archive_reason, follow_up";

const insightsRequestAllColumns = `${insightsRequestBaseColumns}, reached_out_on, spoken_to_on, attended_on, reached_out_in_time, spoken_to_in_time, attended_in_time`;

type InsightsGroupRow = {
  id: string;
  title: string;
  at_capacity: boolean;
};

/**
 * Every request for Insights, including the followed up in time columns in a
 * single scan. If the database doesn't have those columns yet (Postgres
 * 42703), retries with the base 8 columns so the rest of Insights still loads.
 */
async function fetchInsightsRequests(admin: AdminContextValue): Promise<{
  rows: InsightsRequestWithInTimeRow[];
  measuresAvailable: boolean;
}> {
  const load = <R>(columns: string) =>
    fetchAllRows<R>((from, to, includeCount) =>
      inScope(
        admin.supabase
          .from("dashboard_requests")
          .select(columns, includeCount ? { count: "exact" } : undefined),
        admin,
      )
        .order("request_id", { ascending: true })
        .range(from, to),
    );

  try {
    const rows = await load<InsightsRequestRow & InTimeColumns>(
      insightsRequestAllColumns,
    );
    return { rows, measuresAvailable: true };
  } catch (error) {
    if (!isMissingColumn(error)) throw error;
    const rows = await load<InsightsRequestRow>(insightsRequestBaseColumns);
    return { rows, measuresAvailable: false };
  }
}

/**
 * People, requests and groups behind the Insights charts. No names. People
 * come from `dashboard_people` and requests from `dashboard_requests`, so the
 * counts match every other page.
 */
export async function fetchInsights(
  admin: AdminContextValue,
): Promise<InsightsData> {
  const { supabase, churchId } = admin;
  const [peopleRows, requestResult, groupsResult] = await Promise.all([
    fetchAllRows<InsightsPersonRow>((from, to, includeCount) =>
      inScope(
        supabase
          .from("dashboard_people")
          .select(
            "person_id, signed_up_at, newcomer, outcome, furthest_stage, plugged_in",
            includeCount ? { count: "exact" } : undefined,
          ),
        admin,
      )
        .order("person_id", { ascending: true })
        .range(from, to),
    ),
    fetchInsightsRequests(admin),
    supabase
      .from("groups")
      .select("id, title, at_capacity")
      .eq("church_id", churchId)
      .eq("status", "approved")
      .order("title", { ascending: true }),
  ]);
  check(groupsResult);

  const people = peopleRows.map(
    (person): InsightsPerson => ({
      signedUpAt: person.signed_up_at,
      isNewcomer: person.newcomer,
      outcome: person.outcome,
      furthestStage: person.furthest_stage,
      pluggedIn: person.plugged_in,
    }),
  );

  const requests = requestResult.rows.map(
    (row): InsightsRequest => ({
      groupId: row.group_id,
      isNewcomer: row.newcomer ?? false,
      status: row.status,
      requestedAt: row.requested_at,
      archivedAt: row.archived_at,
      archiveReason: row.archive_reason,
      followUp: row.follow_up,
      reachedOn: {
        reachedOut: row.reached_out_on ?? null,
        spokenTo: row.spoken_to_on ?? null,
        attended: row.attended_on ?? null,
      },
      inTime: {
        reachedOut: row.reached_out_in_time ?? null,
        spokenTo: row.spoken_to_in_time ?? null,
        attended: row.attended_in_time ?? null,
      },
    }),
  );

  const groups = ((groupsResult.data ?? []) as unknown as InsightsGroupRow[]).map(
    (group): InsightsGroup => ({
      id: group.id,
      name: group.title,
      atCapacity: group.at_capacity,
    }),
  );

  return {
    people,
    requests,
    groups,
    measuresAvailable: requestResult.measuresAvailable,
  };
}
