"use client";

import { useCallback, useEffect, useState } from "react";
import { ContactBlock } from "@/components/dashboard/ContactBlock";
import { FollowUpReview } from "@/components/dashboard/FollowUpReview";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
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
import { furthestStageLabel } from "@/lib/dashboard/member-status";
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

  // Every request and note, loaded when the drawer opens.
  useEffect(() => {
    let isMounted = true;
    fetchMemberHistory(admin, member.id)
      .then((data) => isMounted && setHistory({ status: "ready", data }))
      .catch(() => isMounted && setHistory({ status: "error" }));
    return () => {
      isMounted = false;
    };
  }, [admin, member.id]);
  const closeReview = useCallback(() => setReviewId(null), []);

  return (
    <>
      <SheetHeader>
        <div className="flex items-center gap-3">
          <PersonAvatar
            name={member.name}
            src={member.avatarUrl}
            className="size-12"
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
            <Badge variant="outline" size="lg">
              {furthestStageLabel(member.furthestStage)}
            </Badge>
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
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
              {member.bio || "They have not added a bio yet."}
            </p>
          </section>

          <MemberRequests
            requestCount={member.requestCount}
            history={history}
            onReview={setReviewId}
          />
        </div>
      </SheetPanel>

      <FollowUpReview requestId={reviewId} onClose={closeReview} />
    </>
  );
}

/** Pill colour by follow-up state, as on the Follow-ups cards. */
const followUpBadge: Record<FollowUpState, "error" | "success" | "outline"> = {
  needs_attention: "error",
  on_track: "success",
  needs_first_contact: "outline",
};

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Every request the person has made (archived ones under Past requests), then
 * everything noted on them, newest first.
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
      <section aria-labelledby="member-groups">
        <h3 id="member-groups" className="font-medium text-muted-foreground text-sm">
          Groups
        </h3>
        <p className="mt-1 text-muted-foreground text-sm">
          {history.status === "loading"
            ? "Loading their requests..."
            : "We could not load their requests. Close and reopen to try again."}
        </p>
      </section>
    );
  }

  const { requests, notes } = history.data;
  // Requests to groups in another service aren't in this admin's view.
  const elsewhere = Math.max(0, requestCount - requests.length);
  const current = requests.filter((request) => request.status !== "archived");
  const past = requests.filter((request) => request.status === "archived");
  const heading =
    requests.length === 0
      ? "Groups"
      : `Groups · ${plural(requests.length, "request")}${
          past.length ? `, ${past.length} archived` : ""
        }`;

  return (
    <>
      <section aria-labelledby="member-groups">
        <h3 id="member-groups" className="font-medium text-muted-foreground text-sm">
          {heading}
        </h3>
        {requests.length === 0 ? (
          <p className="mt-1 text-muted-foreground text-sm">
            {elsewhere
              ? `${plural(elsewhere, "request")} to groups in another service, which you can't see here.`
              : "Hasn't asked to join a group yet."}
          </p>
        ) : (
          <>
            {current.length ? (
              <ul className="mt-2 space-y-2">
                {current.map((request) => (
                  <RequestRow key={request.id} request={request} onReview={onReview} />
                ))}
              </ul>
            ) : null}
            {elsewhere ? (
              <p className="mt-2 text-muted-foreground text-xs">
                {`Plus ${plural(elsewhere, "request")} to groups in another service, which you can't see here.`}
              </p>
            ) : null}
            {past.length ? (
              <details className="group mt-3">
                <summary className="cursor-pointer select-none font-medium text-sm">
                  Past requests ({past.length})
                </summary>
                <ul className="mt-2 space-y-2">
                  {past.map((request) => (
                    <RequestRow key={request.id} request={request} onReview={onReview} />
                  ))}
                </ul>
              </details>
            ) : null}
          </>
        )}
      </section>

      <section aria-labelledby="member-notes">
        <h3 id="member-notes" className="font-medium text-muted-foreground text-sm">
          Notes history
        </h3>
        {notes.length === 0 ? (
          <p className="mt-1 text-muted-foreground text-sm">Nothing noted yet.</p>
        ) : (
          <ol className="mt-3 space-y-3 border-l pl-4 text-sm">
            {notes.map((note, index) => (
              <HistoryEntry
                key={`${note.at}-${index}`}
                entry={note}
                context={note.group}
              />
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

function RequestRow({
  request,
  onReview,
}: {
  request: MemberRequest;
  onReview: (requestId: string) => void;
}) {
  const isPending = request.status === "pending";
  const badges = (
    <>
      {request.groupClosed ? <Badge variant="outline">Group closed</Badge> : null}
      {request.role === "leader" ? <Badge variant="secondary">Leader</Badge> : null}
      {isPending ? (
        <Badge variant={request.followUp ? followUpBadge[request.followUp] : "outline"}>
          {getCardWording(request)}
        </Badge>
      ) : request.status === "archived" ? (
        <Badge variant="outline">
          Archived
          {request.archivedAt ? ` ${formatHistoryDate(request.archivedAt)}` : ""}
          {request.archiveReason ? ` · ${request.archiveReason}` : ""}
        </Badge>
      ) : (
        <Badge variant={request.status === "active" ? "secondary" : "outline"}>
          {requestStatusLabel(request.status, request.stage)}
        </Badge>
      )}
    </>
  );

  if (!isPending) {
    return (
      <li className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5 text-sm">
        <span className="min-w-0 flex-1 font-medium">{request.group}</span>
        {badges}
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => onReview(request.id)}
        aria-label={`Open the request to ${request.group}`}
        className="flex w-full flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1 font-medium">{request.group}</span>
        {badges}
        <span aria-hidden className="text-muted-foreground">
          ›
        </span>
      </button>
    </li>
  );
}
