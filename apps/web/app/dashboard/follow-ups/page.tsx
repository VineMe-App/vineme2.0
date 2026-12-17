"use client";

import { usePageState } from "@/lib/dashboard/session";
import { useRememberFilters } from "@/lib/dashboard/session";
import {
  DashboardLoader,
  usePageLoader,
} from "@/components/dashboard/DashboardLoader";
import { XIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  FollowUpLeaderSection,
  FollowUpSection,
  type StageMeta,
} from "@/components/dashboard/FollowUpSection";
import { FollowUpSheet } from "@/components/dashboard/FollowUpSheet";
import { MemberSheetById } from "@/components/dashboard/MemberSheet";
import { Card, CardPanel } from "@/components/ui/card";
import {
  addFollowUpNote,
  compareByUrgency,
  getFollowUpSection,
  getFollowUpStage,
  type FollowUpSectionId,
  type FollowUpStage,
  toggleFollowUpStep,
} from "@/lib/dashboard/follow-up-utils";
import { useAdmin } from "@/lib/dashboard/admin-context";
import { fetchContactPhone, fetchFollowUps } from "@/lib/dashboard/queries";
import type {
  FollowUp,
  FollowUpState,
  FollowUpStep,
} from "@/lib/dashboard/types";
import { useDashboardQuery } from "@/lib/dashboard/use-dashboard-query";
import { cn } from "@/lib/utils";
import { DashboardPage } from "@/components/dashboard/DashboardPage";
import {
  followUpStates,
  needsAttentionAfter,
  needsAttentionLabel,
  stageLimits,
  stages as stageTerms,
} from "@/lib/dashboard/terms";
import { InfoIcon } from "lucide-react";
import {
  Popover,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";

const stages: (StageMeta & { note: string })[] = [
  {
    id: "not-reached",
    title: stageTerms.notContacted.label,
    note: "Nobody has contacted them",
    variant: "followUp",
  },
  {
    id: "reached-out",
    title: stageTerms.reachedOut.label,
    note: "Next: invite them to the group",
    variant: "followUp",
  },
  {
    id: "invited",
    title: stageTerms.spokenTo.label,
    note: "Waiting for them to attend",
    variant: "followUp",
  },
  {
    id: "attended",
    title: stageTerms.attended.label,
    note: "One step left",
    variant: "attended",
  },
];

export default function FollowUpsPage() {
  // useSearchParams needs a Suspense boundary on prerendered pages.
  return (
    <Suspense fallback={<DashboardLoader label="Loading follow-ups" />}>
      <FollowUpsLoader />
    </Suspense>
  );
}

function FollowUpsLoader() {
  const query = useDashboardQuery(fetchFollowUps);

  const loader = usePageLoader(
    query.status === "loading",
    "Loading follow-ups",
  );
  if (loader || query.status === "loading") return loader;
  if (query.status === "error") {
    return (
      <PageMessage>
        We could not load your follow-ups. Refresh to try again.
      </PageMessage>
    );
  }

  return <FollowUpsView initialPeople={query.data} />;
}

function PageMessage({ children }: { children: React.ReactNode }) {
  return (
    <DashboardPage>
      <p className="text-muted-foreground">{children}</p>
    </DashboardPage>
  );
}

function FollowUpsView({ initialPeople }: { initialPeople: FollowUp[] }) {
  const admin = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  // `?group=<id>` narrows the page to one group, e.g. from the group sheet.
  const searchParams = useSearchParams();
  useRememberFilters(pathname, searchParams.toString());
  const groupFilterId = searchParams.get("group");
  const filterGroupName = groupFilterId
    ? (initialPeople.find((person) => person.groupId === groupFilterId)
        ?.group ?? null)
    : null;
  // Keep unsaved edits and private contact lookups local to this visit.
  const [edits, setEdits] = useState<Record<string, Partial<FollowUp>>>({});
  const people = useMemo(
    () => initialPeople.map((person) => ({ ...person, ...edits[person.id] })),
    [initialPeople, edits],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // The person whose member drawer is open, from a follow-up drawer's name.
  const [memberUserId, setMemberUserId] = useState<string | null>(null);
  const closeMember = useCallback(() => setMemberUserId(null), []);
  const [groupBy, setGroupBy] = usePageState<"stage" | "leader">(
    "follow-ups.groupBy",
    "leader",
  );

  // Phone numbers are private, so look one up only when its sheet opens.
  useEffect(() => {
    const target = people.find((person) => person.id === selectedId);
    if (!target || target.phoneLookedUp) return;

    let isMounted = true;
    fetchContactPhone(admin, target.userId)
      .catch(() => "")
      .then((phone) => {
        if (!isMounted) return;
        setEdits((current) => ({
          ...current,
          [target.id]: { ...current[target.id], phone, phoneLookedUp: true },
        }));
      });

    return () => {
      isMounted = false;
    };
  }, [admin, people, selectedId]);

  const updatePerson = (id: string, update: (person: FollowUp) => FollowUp) => {
    const person = initialPeople.find((row) => row.id === id);
    if (!person) return;
    setEdits((current) => {
      const before = { ...person, ...current[id] };
      const patch = Object.fromEntries(
        Object.entries(update(before)).filter(
          ([key, value]) => before[key as keyof FollowUp] !== value,
        ),
      );
      return { ...current, [id]: { ...current[id], ...patch } };
    });
  };

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setIsSheetOpen(true);
  };

  const handleToggleStep = (id: string, step: FollowUpStep) => {
    updatePerson(id, (person) => toggleFollowUpStep(person, step));
  };

  const handleAddNote = (id: string, note: string) => {
    updatePerson(id, (person) => addFollowUpNote(person, note));
  };

  const handleAddToGroup = (id: string) => {
    updatePerson(id, (person) => ({ ...person, outcome: "added" }));
    setIsSheetOpen(false);
  };

  const handleArchive = (id: string) => {
    updatePerson(id, (person) => ({ ...person, outcome: "archived" }));
    setIsSheetOpen(false);
  };

  const activePeople = people.filter(
    (person) =>
      person.outcome === "active" &&
      (!groupFilterId || person.groupId === groupFilterId),
  );
  const bySection = (sectionId: FollowUpSectionId) =>
    activePeople.filter((person) => getFollowUpSection(person) === sectionId);
  const byStage = (stage: FollowUpStage) =>
    activePeople
      .filter((person) => getFollowUpStage(person) === stage)
      .sort(compareByUrgency);

  // The three follow-up states add up to every pending request, as on
  // Overview. Attended, not yet added is its own count beside them; those
  // past their limit are also in Needs attention.
  const byState = (state: FollowUpState) =>
    activePeople.filter((person) => person.followUp === state).length;
  const needsAttentionCount = byState("needs_attention");
  const states = [
    {
      label: needsAttentionLabel(needsAttentionCount),
      count: needsAttentionCount,
      tone: "destructive" as const,
    },
    {
      label: followUpStates.onTrack.label,
      count: byState("on_track"),
      tone: "success" as const,
    },
    {
      label: followUpStates.needsFirstContact.label,
      count: byState("needs_first_contact"),
      tone: "neutral" as const,
    },
  ];

  // Leaders with the most overdue people first; unled groups last.
  const byLeader = Object.values(
    activePeople.reduce<Record<string, FollowUp[]>>((acc, person) => {
      (acc[person.leader] ??= []).push(person);
      return acc;
    }, {}),
  )
    .map((leaderPeople) => ({
      leader: leaderPeople[0].leader,
      people: leaderPeople,
      overdue: leaderPeople.filter((person) => person.overdueDays).length,
    }))
    .sort(
      (a, b) =>
        Number(a.leader === "No leader yet") -
          Number(b.leader === "No leader yet") ||
        b.overdue - a.overdue ||
        a.leader.localeCompare(b.leader),
    );
  const selectedPerson =
    people.find((person) => person.id === selectedId) ?? null;

  return (
    <DashboardPage>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="font-heading text-balance text-3xl font-bold sm:text-4xl">
            {needsAttentionCount > 0
              ? `Hi ${admin.firstName}, ${needsAttentionCount} ${
                  needsAttentionCount === 1 ? "request" : "requests"
                } ${needsAttentionAfter(needsAttentionCount)}`
              : `Hi ${admin.firstName}, you're all caught up`}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {[admin.churchName, admin.serviceName].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-3 max-w-2xl text-sm">
            Every pending request is in one of three states:{" "}
            {followUpStates.needsFirstContact.label},{" "}
            {followUpStates.onTrack.label} or{" "}
            {followUpStates.needsAttention.label}. Which one depends on how
            long it has waited at its stage. Time limits:{" "}
            {stageLimits
              .map((limit) => `${limit.stage} ${limit.days} days`)
              .join(" · ")}
            .
          </p>
          <div className="mt-2">
            <HowThisWorks />
          </div>
        </div>
      </div>

      <FollowUpTotals
        total={activePeople.length}
        states={states}
        attendedNotAdded={bySection("attended").length}
      />

      {groupFilterId ? (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
          <p className="text-sm">
            <span className="text-muted-foreground">
              Showing follow-ups for{" "}
            </span>
            <span className="font-medium text-foreground">
              {filterGroupName ?? "this group"}
            </span>
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.replace(pathname)}
          >
            <XIcon aria-hidden="true" />
            Clear filter
          </Button>
        </div>
      ) : null}

      <div
        className={cn(
          "flex flex-wrap items-center gap-3",
          groupFilterId ? "mt-4" : "mt-8",
        )}
      >
        <span className="text-muted-foreground text-sm">Group by</span>
        <div
          role="group"
          aria-label="Group follow-ups by"
          className="flex gap-1 rounded-xl bg-muted p-1"
        >
          {(
            [
              ["leader", "Group leader"],
              ["stage", "Status"],
            ] as const
          ).map(([mode, label]) => (
            <Button
              key={mode}
              size="sm"
              variant={groupBy === mode ? "default" : "ghost"}
              aria-pressed={groupBy === mode}
              onClick={() => setGroupBy(mode)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {groupBy === "stage" ? (
        <Accordion
          key={`stage-${groupFilterId ?? "all"}`}
          className="mt-4 space-y-3"
          multiple
          // Every stage starts collapsed; click one to open it.
          defaultValue={[]}
        >
          {stages.map((section) => (
            <FollowUpSection
              key={section.id}
              value={section.id}
              title={section.title}
              variant={section.variant}
              people={byStage(section.id)}
              onSelect={handleSelect}
              onAddToGroup={handleAddToGroup}
            />
          ))}
        </Accordion>
      ) : (
        <Accordion
          key={`leader-${groupFilterId ?? "all"}`}
          className="mt-4 space-y-3"
          multiple
          // Every group starts collapsed; click one to open it.
          defaultValue={[]}
        >
          {byLeader.map((entry) => (
            <FollowUpLeaderSection
              key={entry.leader}
              value={entry.leader}
              leader={entry.leader}
              people={entry.people}
              stages={stages}
              onSelect={handleSelect}
              onAddToGroup={handleAddToGroup}
            />
          ))}
        </Accordion>
      )}

      <FollowUpSheet
        person={selectedPerson}
        open={isSheetOpen}
        onOpenChange={setIsSheetOpen}
        onToggleStep={handleToggleStep}
        onAddNote={handleAddNote}
        onAddToGroup={handleAddToGroup}
        onArchive={handleArchive}
        onOpenPerson={(userId) => {
          setIsSheetOpen(false);
          setMemberUserId(userId);
        }}
      />
      <MemberSheetById userId={memberUserId} onClose={closeMember} />
    </DashboardPage>
  );
}

const toneDot = {
  destructive: "bg-destructive",
  success: "bg-success",
  neutral: "bg-muted-foreground",
} as const;

/**
 * The total, and how it splits into the three follow-up states, so it ties
 * back to Overview. Attended, not yet added sits apart: it's a different job.
 */
function FollowUpTotals({
  total,
  states,
  attendedNotAdded,
}: {
  total: number;
  states: { label: string; count: number; tone: keyof typeof toneDot }[];
  attendedNotAdded: number;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-stretch gap-3">
      <Card>
        <CardPanel className="px-4 py-3">
          <p className="font-heading text-2xl font-bold">{total}</p>
          <p className="mt-1 text-muted-foreground text-xs">
            {total === 1 ? "Pending request" : "Pending requests"}
          </p>
        </CardPanel>
      </Card>
      <span aria-hidden className="self-center text-muted-foreground">
        =
      </span>
      {states.map((state, index) => (
        <div key={state.label} className="flex items-stretch gap-3">
          {index > 0 ? (
            <span aria-hidden className="self-center text-muted-foreground">
              +
            </span>
          ) : null}
          <Card>
            <CardPanel className="px-4 py-3">
              <p className="font-heading text-2xl font-bold">{state.count}</p>
              <p className="mt-1 flex items-center gap-1.5 text-muted-foreground text-xs">
                <span aria-hidden className={cn("size-2 rounded-full", toneDot[state.tone])} />
                {state.label}
              </p>
            </CardPanel>
          </Card>
        </div>
      ))}
      <Card className="border-dashed sm:ml-auto">
        <CardPanel className="px-4 py-3">
          <p className="font-heading text-2xl font-bold">{attendedNotAdded}</p>
          <p className="mt-1 text-muted-foreground text-xs">
            {followUpStates.attendedNotAdded.label}
          </p>
        </CardPanel>
      </Card>
    </div>
  );
}

/** What the three states mean, what counts as pending and what resets the clock. */
function HowThisWorks() {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <InfoIcon aria-hidden />
        How this works
      </PopoverTrigger>
      <PopoverPopup align="start" className="w-[min(30rem,calc(100vw-2rem))]">
        <PopoverTitle className="text-base">How this works</PopoverTitle>
        <p className="mt-1 text-muted-foreground text-sm">
          A pending request is someone who has asked to join a group and
          hasn&rsquo;t been added or archived yet. So {stageTerms.attended.label}{" "}
          still counts until the leader adds them.
        </p>
        <dl className="mt-3 space-y-2 text-sm">
          {(
            [
              [followUpStates.needsFirstContact, "neutral"],
              [followUpStates.onTrack, "success"],
              [followUpStates.needsAttention, "destructive"],
            ] as const
          ).map(([state, tone]) => (
            <div key={state.label}>
              <dt className="flex items-center gap-1.5 font-medium">
                <span aria-hidden className={cn("size-2 rounded-full", toneDot[tone])} />
                {state.label}
              </dt>
              <dd className="text-muted-foreground">{state.description}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-muted-foreground text-sm">
          {stageTerms.notContacted.label}{" "}counts from the request, and only
          first contact stops it. After that, the clock restarts whenever the
          stage moves forward, the request&rsquo;s status changes or a leader adds a
          note.
        </p>
        <p className="mt-3 text-muted-foreground text-sm">
          Ticking stages, adding notes, adding to a group and archiving here
          aren&rsquo;t saved yet.
        </p>
      </PopoverPopup>
    </Popover>
  );
}
