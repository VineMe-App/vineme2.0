"use client";

import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ContactBlock } from "@/components/dashboard/ContactBlock";
import { FollowUpReview } from "@/components/dashboard/FollowUpReview";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import {
  FurthestStageBadge,
  StageBadge,
} from "@/components/dashboard/StageBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAdmin } from "@/lib/dashboard/admin-context";
import {
  fetchContactPhone,
  fetchMember,
  fetchMemberBio,
  fetchMemberHistory,
} from "@/lib/dashboard/queries";
import type {
  FollowUpState,
  Member,
  MemberHistory,
  MemberRequest,
} from "@/lib/dashboard/types";
import { requestStatusLabel } from "@/lib/dashboard/utils";
import { needsHelp, people } from "@/lib/dashboard/terms";
import { getCardWording } from "@/lib/dashboard/follow-up-wording";
import { FollowUpStateDot } from "@/components/dashboard/FollowUpCounts";
import { HistoryEntry, formatHistoryDate } from "@/components/dashboard/HistoryEntry";

interface MemberSheetProps {
  member: Member | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type HistoryState =
  | { status: "loading" }
  | { status: "ready"; data: MemberHistory }
  | { status: "error" };

type PhoneState =
  | { status: "loading" }
  | { status: "ready"; phone: string }
  | { status: "error" };

type BioState =
  | { status: "loading" }
  | { status: "ready"; bio: string }
  | { status: "error" };

export function MemberSheet({ member, open, onOpenChange }: MemberSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetPopup className="sm:max-w-lg">
        {member ? <MemberDetails key={member.id} member={member} /> : null}
      </SheetPopup>
    </Sheet>
  );
}

type MemberLookup =
  | { status: "loading" }
  | { status: "ready"; member: Member }
  | { status: "missing" }
  | { status: "error" };

/**
 * The member drawer for someone known only by user ID, for example from a
 * follow-up drawer. Opens straight away and loads them the same way the
 * Members page does, so a slow or failed lookup shows in the drawer instead
 * of the click seeming to do nothing.
 */
export function MemberSheetById({
  userId,
  onClose,
}: {
  /** The person to show, or null when closed. */
  userId: string | null;
  onClose: () => void;
}) {
  const admin = useAdmin();
  // Each result is tagged with the person and attempt it is for, so a new
  // person or a retry shows "loading" at once, never the previous result.
  const [result, setResult] = useState<{
    key: string;
    lookup: MemberLookup;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${userId}:${attempt}`;
  const lookup: MemberLookup =
    result?.key === key ? result.lookup : { status: "loading" };

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    const done = (next: MemberLookup) => {
      if (isMounted) setResult({ key: `${userId}:${attempt}`, lookup: next });
    };
    fetchMember(admin, userId)
      .then((found) =>
        done(found ? { status: "ready", member: found } : { status: "missing" }),
      )
      .catch(() => done({ status: "error" }));
    return () => {
      isMounted = false;
    };
  }, [admin, userId, attempt]);

  return (
    <Sheet
      open={Boolean(userId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetPopup className="sm:max-w-lg">
        {lookup.status === "ready" ? (
          <MemberDetails key={lookup.member.id} member={lookup.member} />
        ) : (
          <MemberLookupMessage
            lookup={lookup}
            onRetry={() => setAttempt((count) => count + 1)}
          />
        )}
      </SheetPopup>
    </Sheet>
  );
}

function MemberLookupMessage({
  lookup,
  onRetry,
}: {
  lookup: Exclude<MemberLookup, { status: "ready" }>;
  onRetry: () => void;
}) {
  const title =
    lookup.status === "loading"
      ? "Loading their details..."
      : lookup.status === "missing"
        ? "We could not find this person"
        : "We could not load their details";
  const description =
    lookup.status === "loading"
      ? "This can take a few seconds."
      : lookup.status === "missing"
        ? "They are not in the member list for your church and service."
        : "Check your connection and try again.";

  return (
    <SheetHeader>
      <SheetTitle>{title}</SheetTitle>
      <SheetDescription>{description}</SheetDescription>
      {lookup.status === "error" ? (
        <div className="mt-3">
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </SheetHeader>
  );
}

function MemberDetails({ member }: { member: Member }) {
  const admin = useAdmin();
  const [phoneState, setPhoneState] = useState<PhoneState>({
    status: "loading",
  });

  // Phone numbers are private, so look one up only when the sheet opens.
  useEffect(() => {
    let isMounted = true;
    fetchContactPhone(admin, member.id)
      .then((phone) => isMounted && setPhoneState({ status: "ready", phone }))
      .catch(() => isMounted && setPhoneState({ status: "error" }));
    return () => {
      isMounted = false;
    };
  }, [admin, member.id]);

  const phone = phoneState.status === "ready" ? phoneState.phone : "";
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryState>({ status: "loading" });
  // Goes up when a change is saved from here, to load their history again.
  const [historyVersion, setHistoryVersion] = useState(0);

  // Every request and note, loaded when the drawer opens.
  useEffect(() => {
    let isMounted = true;
    fetchMemberHistory(admin, member.id)
      .then((data) => isMounted && setHistory({ status: "ready", data }))
      .catch(() => isMounted && setHistory({ status: "error" }));
    return () => {
      isMounted = false;
    };
  }, [admin, member.id, historyVersion]);

  // Their bio, also only for the person whose drawer is open.
  const [bioState, setBioState] = useState<BioState>({ status: "loading" });
  useEffect(() => {
    let isMounted = true;
    fetchMemberBio(admin, member.id)
      .then((bio) => isMounted && setBioState({ status: "ready", bio }))
      .catch(() => isMounted && setBioState({ status: "error" }));
    return () => {
      isMounted = false;
    };
  }, [admin, member.id]);
  const closeReview = useCallback(() => setReviewId(null), []);
  const reloadHistory = useCallback(
    () => setHistoryVersion((version) => version + 1),
    [],
  );

  return (
    <>
      <SheetHeader>
        <div className="flex items-center gap-3">
          <PersonAvatar
            personId={member.id}
            name={member.name}
            src={member.avatarUrl}
            className="size-12"
            enlargeable
            fallbackClassName="text-sm"
          />
          <div>
            <SheetTitle>{member.name}</SheetTitle>
            <SheetDescription>
              {people.signedUp.label} {member.joinedOn}
            </SheetDescription>
          </div>
        </div>
      </SheetHeader>

      <SheetPanel>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" size="lg">
              {member.role}
            </Badge>
            <FurthestStageBadge stage={member.furthestStage} />
            {member.needsHelp ? (
              <Badge variant="warning" size="lg">
                {needsHelp.needsHelp.label}
              </Badge>
            ) : null}
            {member.isNewcomer && member.role !== people.newcomer.label ? (
              <Badge variant="info" size="lg">
                {people.newcomer.label}
              </Badge>
            ) : null}
          </div>

          <ContactBlock
            headingId="member-contact"
            rows={[
              {
                key: member.id,
                personId: member.id,
                name: member.name,
                avatarUrl: member.avatarUrl,
                phone,
                state: phoneState.status === "loading" ? "loading" : phoneState.status === "error" ? "error" : "ready",
              },
            ]}
          />

          <section aria-labelledby="member-about">
            <h3
              id="member-about"
              className="font-medium text-muted-foreground text-sm"
            >
              About
            </h3>
            {bioState.status === "ready" ? (
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
                {bioState.bio || "They have not added a bio yet."}
              </p>
            ) : (
              <EmptyLine>
                {bioState.status === "loading"
                  ? "Looking up their bio..."
                  : "We could not look up their bio."}
              </EmptyLine>
            )}
          </section>

          <MemberRequests
            requestCount={member.requestCount}
            history={history}
            onReview={setReviewId}
          />
        </div>
      </SheetPanel>

      <FollowUpReview
        requestId={reviewId}
        onClose={closeReview}
        onSaved={reloadHistory}
      />
    </>
  );
}

/** Pill colour by follow-up state, as on the Follow-ups cards. */
const followUpBadge: Record<FollowUpState, "error" | "success" | "outline"> = {
  needs_attention: "error",
  on_track: "success",
  needs_first_contact: "outline",
};

/**
 * Their pending requests, the groups they're in, requests that ended, then
 * everything noted on any of them, newest first.
 */
function MemberRequests({
  requestCount,
  history,
  onReview,
}: {
  /** Every request in any service, so we can say how many are out of view. */
  requestCount: number;
  history: HistoryState;
  onReview: (requestId: string) => void;
}) {
  if (history.status !== "ready") {
    return (
      <DrawerSection id="member-requests" heading="Requests">
        <EmptyLine>
          {history.status === "loading"
            ? "Loading their requests..."
            : "We could not load their requests. Close and reopen to try again."}
        </EmptyLine>
      </DrawerSection>
    );
  }

  const { requests, notes } = history.data;
  // Requests to groups in another service aren't in this admin's view.
  const elsewhere = Math.max(0, requestCount - requests.length);
  const pending = requests.filter((request) => request.status === "pending");
  const groups = requests.filter((request) => request.status === "active");
  const ended = requests.filter(
    (request) => request.status !== "pending" && request.status !== "active",
  );
  const hasLeft = ended.some((request) => request.status !== "archived");

  return (
    <>
      <DrawerSection id="member-requests" heading="Requests">
        {pending.length ? (
          <ul className="mt-2 space-y-2">
            {pending.map((request) => (
              <PendingRow key={request.id} request={request} onReview={onReview} />
            ))}
          </ul>
        ) : (
          <EmptyLine>
            {requestCount === 0
              ? "Hasn't asked to join a group yet."
              : elsewhere
                ? "None pending in your service."
                : "None pending."}
          </EmptyLine>
        )}
        {elsewhere ? (
          <p className="mt-2 text-muted-foreground text-xs">
            {`${requests.length ? "Plus " : ""}${elsewhere} ${
              elsewhere === 1 ? "request" : "requests"
            } to groups in another service, which you can't see here.`}
          </p>
        ) : null}
      </DrawerSection>

      <DrawerSection id="member-groups" heading="Groups">
        <RequestList requests={groups} />
      </DrawerSection>

      <DrawerSection
        id="member-ended"
        heading={hasLeft ? "Left and archived" : "Archived"}
      >
        <RequestList requests={ended} />
      </DrawerSection>

      <DrawerSection id="member-notes" heading="Notes history">
        {notes.length === 0 ? (
          <EmptyLine>Nothing noted yet.</EmptyLine>
        ) : (
          <ol className="mt-2 space-y-3.5">
            {notes.map((note, index) => (
              <HistoryEntry
                key={`${note.at}-${index}`}
                entry={note}
                context={note.group}
              />
            ))}
          </ol>
        )}
      </DrawerSection>
    </>
  );
}

function DrawerSection({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="font-medium text-muted-foreground text-sm">
        {heading}
      </h3>
      {children}
    </section>
  );
}

function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-muted-foreground text-sm">{children}</p>;
}

/** A pending request: its stage and how long it has been. Opens the follow-up. */
function PendingRow({
  request,
  onReview,
}: {
  request: MemberRequest;
  onReview: (requestId: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onReview(request.id)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="sr-only">Open the request to </span>
          <span className="font-medium">{request.group}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            <StageBadge stage={request.stage ?? 0} />
            <Badge
              variant={request.followUp ? followUpBadge[request.followUp] : "outline"}
              className="gap-1.5 px-1.5"
            >
              {/* The same dot as on the Follow-ups cards. */}
              {request.followUp ? <FollowUpStateDot state={request.followUp} /> : null}
              {getCardWording(request)}
            </Badge>
            <GroupBadges request={request} />
          </span>
        </span>
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

/** Groups they're in, or requests that ended, with how and when. */
function RequestList({ requests }: { requests: MemberRequest[] }) {
  if (requests.length === 0) return <EmptyLine>None</EmptyLine>;
  return (
    <ul className="mt-2 space-y-2">
      {requests.map((request) => (
        <li
          key={request.id}
          className="rounded-lg border px-3 py-2.5 text-sm"
        >
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">{request.group}</span>
            <GroupBadges request={request} />
          </span>
          {request.status === "active" ? null : (
            <span className="mt-0.5 block text-muted-foreground text-xs">
              {[
                request.status === "archived" && request.archivedAt
                  ? `Archived ${formatHistoryDate(request.archivedAt)}`
                  : requestStatusLabel(request.status, request.stage),
                request.archiveReason,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function GroupBadges({ request }: { request: MemberRequest }) {
  return (
    <>
      {request.groupClosed ? <Badge variant="outline">Group closed</Badge> : null}
      {request.role === "leader" ? <Badge variant="secondary">Leader</Badge> : null}
    </>
  );
}
