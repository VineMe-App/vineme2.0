"use client";

import { CalendarIcon, ChevronRightIcon, MapPinIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useState } from "react";
import {
  FollowUpCounts,
  FollowUpStateDot,
} from "@/components/dashboard/FollowUpCounts";
import { FollowUpReview } from "@/components/dashboard/FollowUpReview";
import { GroupImage } from "@/components/dashboard/GroupImage";
import { MemberSheetById } from "@/components/dashboard/MemberSheet";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { StageBadge } from "@/components/dashboard/StageBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@/components/ui/sheet";
import type { FollowUpState, Group, GroupPerson } from "@/lib/dashboard/types";
import { ledByLabel } from "@/lib/dashboard/utils";
import {
  followUpStates,
  groupTerms,
  requestStatuses,
} from "@/lib/dashboard/terms";

/** Read out after a pending request's name, for its follow-up state dot. */
const followUpStateLabel: Record<FollowUpState, string> = {
  needs_attention: followUpStates.needsAttention.label,
  on_track: followUpStates.onTrack.label,
  needs_first_contact: followUpStates.needsFirstContact.label,
};

interface GroupSheetProps {
  group: Group | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GroupSheet({ group, open, onOpenChange }: GroupSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetPopup className="sm:max-w-lg">
        {group ? <GroupDetails key={group.id} group={group} /> : null}
      </SheetPopup>
    </Sheet>
  );
}

function GroupDetails({ group }: { group: Group }) {
  const activePeople = group.people.filter(
    (person) => person.status === "active",
  );
  const pendingPeople = group.people.filter(
    (person) => person.status === "pending",
  );
  const [memberId, setMemberId] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const closeMember = useCallback(() => setMemberId(null), []);
  const closeRequest = useCallback(() => setRequestId(null), []);

  return (
    <>
      <SheetHeader>
        <SheetTitle>{group.name}</SheetTitle>
        <SheetDescription>
          {group.area} · {group.meets}
        </SheetDescription>
      </SheetHeader>

      <SheetPanel>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" size="lg" className="h-auto min-w-0 shrink whitespace-normal py-0.5 text-left sm:h-auto">
              {ledByLabel(group.leaders.map((leader) => leader.name))}
            </Badge>
            <Badge variant="outline" size="lg">
              {group.status === "closed"
                ? groupTerms.closed.label
                : group.atCapacity
                  ? groupTerms.atCapacity.label
                  : groupTerms.takingNewMembers.label}
            </Badge>
          </div>

          {pendingPeople.length > 0 ? (
            <PeopleSection
              id="group-pending"
              title={`${requestStatuses.pending.label} requests (${pendingPeople.length})`}
              aside={
                <FollowUpCounts
                  counts={group.followUpCounts}
                  onLight
                  className="gap-x-4"
                />
              }
              people={pendingPeople}
              openLabel="Open the request from"
              onOpen={(person) => setRequestId(person.id)}
              renderMarker={(person) =>
                person.followUp ? (
                  <>
                    <FollowUpStateDot state={person.followUp} onLight />
                    <span className="sr-only">
                      , {followUpStateLabel[person.followUp]}
                    </span>
                  </>
                ) : null
              }
              renderBadge={(person) => <StageBadge stage={person.stage} />}
            />
          ) : null}

          <PeopleSection
            id="group-members"
            title={`Members (${activePeople.length})`}
            people={activePeople}
            emptyText="No active members yet."
            openLabel="Open member details for"
            onOpen={(person) => setMemberId(person.userId)}
            renderBadge={(person) =>
              person.role === "leader" ? (
                <Badge variant="secondary">Leader</Badge>
              ) : null
            }
          />

          <GroupImage
            src={group.imageUrl}
            alt={group.name}
            sizes="(min-width: 640px) 512px, 100vw"
          />


          <section aria-labelledby="group-about">
            <h3
              id="group-about"
              className="font-medium text-muted-foreground text-sm"
            >
              About this group
            </h3>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
              {group.description || "No description added yet."}
            </p>
          </section>

          <section aria-labelledby="group-meeting">
            <h3
              id="group-meeting"
              className="font-medium text-muted-foreground text-sm"
            >
              When and where
            </h3>
            <ul className="mt-2 space-y-2 text-sm">
              <li className="flex items-start gap-2">
                <CalendarIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                {group.meets}
              </li>
              <li className="flex items-start gap-2">
                <MapPinIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <span>
                  {group.area}
                  {group.address && group.address !== group.area ? (
                    <span className="block text-muted-foreground">
                      {group.address}
                    </span>
                  ) : null}
                </span>
              </li>
            </ul>
          </section>
        </div>
      </SheetPanel>

      <SheetFooter className="flex-col sm:flex-col">
        {group.pendingRequests > 0 ? (
          <Button
            size="xl"
            className="w-full"
            render={
              <Link href={`/dashboard/follow-ups?group=${group.id}`} />
            }
          >
            Review follow-ups
          </Button>
        ) : null}
        {group.whatsappLink ? (
          <Button
            size="xl"
            variant="outline"
            className="w-full"
            render={
              <a href={group.whatsappLink} target="_blank" rel="noreferrer" />
            }
          >
            Open WhatsApp group
          </Button>
        ) : null}
        <Button
          size="xl"
          variant="outline"
          className="w-full"
          render={
            <Link href={`/dashboard/insights?tab=groups&group=${group.id}`} />
          }
        >
          View insights
        </Button>
      </SheetFooter>

      <MemberSheetById userId={memberId} onClose={closeMember} />
      <FollowUpReview
        requestId={requestId}
        onClose={closeRequest}
        onOpenPerson={(userId) => {
          setRequestId(null);
          setMemberId(userId);
        }}
      />
    </>
  );
}

function PeopleSection({
  id,
  title,
  aside,
  people,
  emptyText,
  openLabel,
  onOpen,
  renderMarker,
  renderBadge,
}: {
  id: string;
  title: string;
  /** Shown at the other end of the heading. */
  aside?: ReactNode;
  people: GroupPerson[];
  emptyText?: string;
  /** Read out before each name, to say what the row opens. */
  openLabel: string;
  onOpen: (person: GroupPerson) => void;
  /** Shown just after the name, such as a pending request's follow-up state dot. */
  renderMarker?: (person: GroupPerson) => ReactNode;
  renderBadge: (person: GroupPerson) => ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 id={id} className="font-medium text-muted-foreground text-sm">
          {title}
        </h3>
        {aside}
      </div>
      {people.length === 0 ? (
        <p className="mt-2 text-muted-foreground text-sm">{emptyText}</p>
      ) : (
        <ul className="-mx-2 mt-1">
          {people.map((person) => (
            <li key={person.id} className="flex items-center">
              {/* Outside the row's button, so the photo can enlarge on its own. */}
              <span className="flex p-2 pr-0">
                <PersonAvatar
                  personId={person.userId}
                  name={person.name}
                  src={person.avatarUrl}
                  className="size-8"
                  fallbackClassName="text-xs"
                  enlargeable
                />
              </span>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpen(person)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-2 text-left text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2 font-medium">
                  <span className="min-w-0">
                    <span className="sr-only">{openLabel} </span>
                    {person.name}
                  </span>
                  {renderMarker?.(person)}
                </span>
                {renderBadge(person)}
                <ChevronRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
