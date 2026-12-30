export type FollowUpStep = "reachedOut" | "invited" | "attended";

/** A pending request's follow-up state, from `dashboard_requests.follow_up`. */
export type FollowUpState =
  | "needs_first_contact"
  | "on_track"
  | "needs_attention";

export interface PendingRequestChartItem {
  group: string;
  followUp: FollowUpState;
  progress: Record<FollowUpStep, string | null>;
}

/** How many people are in one follow-up state, with the words that follow the number. */
export interface FollowUpCount {
  state: FollowUpState;
  count: number;
  /** For example "need attention". */
  label: string;
}

/** One line in a request's history: the request, a stage change, a note or a status change. */
export interface FollowUpHistoryEntry {
  /** ISO timestamp. */
  at: string;
  kind: "requested" | "stage" | "note" | "status";
  /** What happened, or the note itself when `kind` is "note". */
  text: string;
  /** Anything written alongside it, e.g. the note on a stage change. */
  detail?: string;
  /** The stage it left the request at, for "requested" (0) and "stage". */
  stage?: number;
  /** How the request ended, for the "status" lines that end it. */
  result?: "added" | "left" | "archived";
  /** Who made it, when `group_membership_notes.created_by_user_id` names someone we can see. */
  by?: string;
}

export interface FollowUp {
  id: string;
  userId: string;
  name: string;
  avatarUrl?: string | null;
  group: string;
  groupId: string;
  /** Active leader(s) of the group, or "No leader yet". */
  leader: string;
  /** The group's active leaders, for the drawer's contact block. */
  leaders?: { id: string; name: string }[];
  /** Current stage: 0 Not contacted, 1 Reached out, 2 Spoken to, 3 Attended. */
  stage?: number;
  /** ISO timestamp the request reached its current stage, when recorded. */
  stageAt?: string | null;
  /** ISO timestamp of the last action that resets the clock (see the glossary). */
  lastActionAt?: string | null;
  /** Every recorded event on this request, oldest first. */
  history?: FollowUpHistoryEntry[];
  requestedOn: string;
  /** ISO timestamp the request was made. */
  requestedAt: string;
  requestedDaysAgo: number;
  followUp: FollowUpState;
  /** Days past the stage's limit, when it needs attention. */
  overdueDays?: number;
  dueInDays?: number;
  /** Which time limit applies, e.g. "Reach out within 6 days of the request". */
  dueReason?: string;
  fromEmail?: boolean;
  /** Empty until looked up with get_user_contact_admin. */
  phone: string;
  phoneLookedUp?: boolean;
  referredBy?: string;
  referralNote?: string;
  progress: Record<FollowUpStep, string | null>;
  /** Date and text of the latest journey_status_change note, if any. */
  lastUpdatedOn?: string;
  lastUpdateNote?: string;
  notes: string[];
  outcome: "active" | "added" | "archived";
}

export interface GroupPerson {
  /** The request (group membership) id. */
  id: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  status: string;
  stage: number;
  /** A pending request's follow-up state. */
  followUp: FollowUpState | null;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  whatsappLink: string | null;
  address: string;
  people: GroupPerson[];
  area: string;
  meets: string;
  /** The group's active leaders, A to Z by full name. */
  leaders: {
    /** The leader's `users.id`. */
    id: string;
    name: string;
    firstName: string;
    avatarUrl: string | null;
  }[];
  members: number;
  atCapacity: boolean;
  /** Pending approval and denied groups are left out. */
  status: "approved" | "closed";
  /** Pending requests by follow-up state, leaving out the empty ones. */
  followUpCounts: FollowUpCount[];
  pendingRequests: number;
  latitude: number | null;
  longitude: number | null;
}

export interface MemberGroup {
  /** The request (group membership) id. */
  id: string;
  group: string;
  /** The group has been closed (`groups.status = 'closed'`). */
  groupClosed: boolean;
  role: string;
  /** pending, active (Added), inactive (Left) or archived. */
  status: string;
  /** `journey_status`: empty, 1, 2 or 3. */
  stage: number | null;
}

export interface Member {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** Admin, Leader, Newcomer or Existing member, from `dashboard_people.role`. */
  role: string;
  /** The outcome's label: Connected, Not yet connected, Archived or No requests. */
  status: string;
  outcome: PersonOutcome;
  furthestStage: FurthestStage;
  /** Every request they've made, in any service, from `dashboard_people.requests`. */
  requestCount: number;
  /** Open (pending) requests, from `dashboard_people.pending_requests`. */
  pendingRequests: number;
  /** Pending requests that need attention, from `dashboard_people.needs_attention_requests`. */
  needsAttentionCount: number;
  /** Pressed "I can't find a group" and it hasn't been resolved. */
  needsHelp: boolean;
  /** Groups they're in now (active memberships), A to Z. */
  groups: string[];
  joined: string;
  joinedOn: string;
  bio: string;
  isNewcomer: boolean;
  /** Every request the person has made, in any status, newest first. */
  memberships: MemberGroup[];
  /** ISO timestamp, for sorting. */
  joinedAt: string;
  /** Signed up in the last 30 days (New), from `dashboard_people.is_new`. */
  isNew: boolean;
}

/** One request in the member drawer, from `dashboard_requests`. */
export interface MemberRequest {
  id: string;
  group: string;
  groupClosed: boolean;
  role: string;
  /** pending, active (Added), inactive (Left) or archived. */
  status: string;
  stage: number;
  requestedAt: string;
  stageAt: string | null;
  lastActionAt: string | null;
  followUp: FollowUpState | null;
  archivedAt: string | null;
  archiveReason: string | null;
}

/** A line in the member drawer's notes history: a history entry with its group. */
export interface MemberNote extends FollowUpHistoryEntry {
  group: string;
}

export interface MemberHistory {
  requests: MemberRequest[];
  /** Every note, stage change and status change across their requests, newest first. */
  notes: MemberNote[];
}

export interface OverviewData {
  totalPeople: number;
  needsHelp: number;
  pendingRequests: number;
  needAttention: number;
  groups: number;
  groupsAtCapacity: number;
  /** Counts since the start of this week (Monday). */
  thisWeek: { newRequests: number; resolved: number; signUps: number };
  /** The people with the most open requests, most first. */
  mostOpen: Member[];
}

/** A person's outcome, from `dashboard_people.outcome`. */
export type PersonOutcome =
  | "connected"
  | "not_yet_connected"
  | "archived"
  | "no_requests"
  | "check_data";

/** A person's furthest stage, from `dashboard_people.furthest_stage`. */
export type FurthestStage =
  | "connected"
  | "spoken_to"
  | "reached_out"
  | "not_contacted"
  | "archived"
  | "no_requests"
  | "check_data";

/** One member, for Insights. No names. */
export interface InsightsPerson {
  signedUpAt: string;
  isNewcomer: boolean;
  outcome: PersonOutcome;
  furthestStage: FurthestStage;
  /** Connected, then added to the group, even if they've since left. */
  pluggedIn: boolean;
}

/** A followed up in time result: null while it isn't known yet (DEC-3). */
export type InTimeResult = "hit" | "miss" | null;

export type InTimeMeasure = "reachedOut" | "spokenTo" | "attended";

/** One request, for Insights. No names. */
export interface InsightsRequest {
  groupId: string;
  isNewcomer: boolean;
  /** pending, active (Added), inactive (Left) or archived. */
  status: string;
  requestedAt: string;
  archivedAt: string | null;
  archiveReason: string | null;
  followUp: FollowUpState | null;
  /** The day each stage was first reached (YYYY-MM-DD), when the view has it. */
  reachedOn: Record<InTimeMeasure, string | null>;
  inTime: Record<InTimeMeasure, InTimeResult>;
}

export interface InsightsGroup {
  id: string;
  name: string;
  atCapacity: boolean;
}

export interface InsightsData {
  people: InsightsPerson[];
  requests: InsightsRequest[];
  /** Active (approved) groups, A to Z. */
  groups: InsightsGroup[];
  /**
   * False until the database has the followed up in time columns on
   * `dashboard_requests`, so the Team and Groups measures can't be shown yet.
   */
  measuresAvailable: boolean;
}
