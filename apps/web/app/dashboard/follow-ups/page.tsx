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
import { FollowUpGuide } from "@/components/dashboard/FollowUpGuide";
import {
  FollowUpLeaderSection,
  FollowUpSection,
  type StageMeta,
} from "@/components/dashboard/FollowUpSection";
import { FollowUpSheet } from "@/components/dashboard/FollowUpSheet";
import { MemberSheetById } from "@/components/dashboard/MemberSheet";
import {
  addFollowUpNote,
  compareByAttention,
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
  stages as stageTerms,
} from "@/lib/dashboard/terms";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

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
      <DashboardPage>
        <Alert variant="error" className="">
          <AlertTitle>We could not load your follow-ups</AlertTitle>
          <AlertDescription>Refresh to try again.</AlertDescription>
        </Alert>
      </DashboardPage>
    );
  }

  return <FollowUpsView initialPeople={query.data} />;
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

  // The same order as Groups, with unled groups last.
  const byLeader = Object.values(
    activePeople.reduce<Record<string, FollowUp[]>>((acc, person) => {
      (acc[person.leader] ??= []).push(person);
      return acc;
    }, {}),
  )
    .map((leaderPeople) => ({
      leader: leaderPeople[0].leader,
      people: leaderPeople,
      order: {
        name: leaderPeople.map((person) => person.group).sort()[0],
        pending: leaderPeople.length,
        needAttention: leaderPeople.filter(
          (person) => person.followUp === "needs_attention",
        ).length,
      },
    }))
    .sort(
      (a, b) =>
        Number(a.leader === "No leader yet") -
          Number(b.leader === "No leader yet") ||
        compareByAttention(a.order, b.order),
    );
  const selectedPerson =
    people.find((person) => person.id === selectedId) ?? null;

  return (
    <DashboardPage>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="font-heading text-balance text-3xl font-bold sm:text-4xl">
          {needsAttentionCount > 0
            ? `Hi ${admin.firstName}, ${needsAttentionCount} ${
                needsAttentionCount === 1 ? "request" : "requests"
              } ${needsAttentionAfter(needsAttentionCount)}`
            : `Hi ${admin.firstName}, you're all caught up`}
        </h1>
        <FollowUpGuide />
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
              ["stage", "Stage"],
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
              stage={section.id}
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
 * The total, joined to the tray of three follow-up states that add up to it,
 * so it ties back to Overview. Attended, not yet added sits apart: it's a
 * different job.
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
    <div className="mt-6 grid gap-3 lg:grid-cols-[minmax(0,4.2fr)_minmax(0,1fr)] lg:gap-8 xl:gap-12">
      {/* Two trays 24px apart, joined by the neck: top to bottom when they stack. */}
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className={cn(tray, "lg:flex-1")}>
          <TotalCard
            count={total}
            label={total === 1 ? "Pending request" : "Pending requests"}
            className="h-full border-0"
          />
        </div>
        <div className={cn(tray, "relative grid grid-cols-3 gap-2 lg:flex-[3.2]")}>
          <TrayNeck />
          {states.map((state) => (
            <TotalCard key={state.label} {...state} />
          ))}
        </div>
      </div>
      <TotalCard
        count={attendedNotAdded}
        label={followUpStates.attendedNotAdded.label}
        className="lg:self-center"
      />
    </div>
  );
}

const tray = "rounded-3xl bg-tray p-2";

/**
 * The pinched neck between the two trays, like two droplets joining. It fills
 * the 24px gap and overlaps each tray by 1px so no seam shows. Side by side,
 * its ends run the whole straight part of the trays' sides, meeting the
 * rounded corners (the trays' height less 2 × 24px). Stacked, it turns 90° and
 * stays 48px wide.
 */
function TrayNeck() {
  return (
    <svg
      viewBox="0 0 24 48"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute bottom-[calc(100%-12px)] left-1/2 h-12 w-6.5 -translate-x-1/2 rotate-90 text-tray lg:top-6 lg:right-[calc(100%-1px)] lg:bottom-auto lg:left-auto lg:h-[calc(100%-3rem)] lg:translate-x-0 lg:rotate-0"
    >
      <path
        fill="currentColor"
        d="M0 0C0 10 5 14 12 14C19 14 24 10 24 0V48C24 38 19 34 12 34C5 34 0 38 0 48Z"
      />
    </svg>
  );
}

function TotalCard({
  count,
  label,
  tone,
  className,
}: {
  count: number;
  label: string;
  tone?: keyof typeof toneDot;
  className?: string;
}) {
  return (
    <div className={cn("rounded-2xl border bg-card px-4 py-3", className)}>
      <p className="font-heading text-2xl font-bold">{count}</p>
      {/* The dot sits on the first line when the label wraps (mt-1 centres it on a 16px line). */}
      <p className="mt-2 flex items-start gap-2 text-muted-foreground text-xs">
        {tone ? (
          <span
            aria-hidden
            className={cn("mt-1 size-2 shrink-0 rounded-full", toneDot[tone])}
          />
        ) : null}
        {label}
      </p>
    </div>
  );
}
