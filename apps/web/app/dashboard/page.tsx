"use client";

import { usePageLoader } from "@/components/dashboard/DashboardLoader";
import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DashboardPage } from "@/components/dashboard/DashboardPage";
import { IconAction } from "@/components/dashboard/IconAction";
import { MemberSheet } from "@/components/dashboard/MemberSheet";
import { PendingRequestsChart } from "@/components/dashboard/PendingRequestsChart";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CardFrame,
  CardFrameDescription,
  CardFrameHeader,
  CardFrameTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdmin } from "@/lib/dashboard/admin-context";
import { startOfPeriod } from "@/lib/dashboard/insights-filters";
import {
  fetchOverview,
  fetchPendingRequestsForChart,
} from "@/lib/dashboard/queries";
import {
  groupTerms,
  needsAttentionAfter,
  needsHelp,
  requestStatuses,
} from "@/lib/dashboard/terms";
import type { Member, OverviewData } from "@/lib/dashboard/types";
import { useDashboardQuery } from "@/lib/dashboard/use-dashboard-query";
import { waitingChangeLabel } from "@/lib/dashboard/utils";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const SHOW_INVITE_USER = false;

export default function OverviewPage() {
  const { churchName, serviceName } = useAdmin();
  const query = useDashboardQuery(fetchOverview);
  const overview = query.data;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const selectedMember =
    overview?.mostOpen.find((member) => member.id === selectedId) ?? null;
  const handleSelectMember = (id: string) => {
    setSelectedId(id);
    setIsSheetOpen(true);
  };
  const pendingChart = useDashboardQuery(fetchPendingRequestsForChart);

  const loader = usePageLoader(query.status === "loading" || pendingChart.status === "loading", "Loading overview");
  if (loader) return loader;

  return (
    <DashboardPage>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-heading text-balance text-3xl font-bold sm:text-4xl">
            {churchName ?? "Your church"}
          </h1>
          {serviceName ? (
            <p className="mt-2 text-muted-foreground">{serviceName}</p>
          ) : null}
        </div>
        {/* Hidden until DEV-6 makes inviting work; set to true to bring it back. */}
        {SHOW_INVITE_USER ? <Button size="xl">Invite user</Button> : null}
      </div>

      {query.status === "error" ? (
        <Alert variant="error" className="mt-8">
          <AlertTitle>We could not load your numbers</AlertTitle>
          <AlertDescription>Refresh to try again.</AlertDescription>
        </Alert>
      ) : (
        <>
          <StatCards overview={overview} />
          <ThisWeek week={overview?.thisWeek} />
        </>
      )}

      <div className="mt-8">
        <PendingRequestsChart
          people={pendingChart.data}
          hasError={pendingChart.status === "error"}
        />
      </div>

      <MostOpenRequests
        status={query.status}
        overview={overview}
        onSelect={handleSelectMember}
      />

      <MemberSheet
        member={selectedMember}
        open={isSheetOpen}
        onOpenChange={setIsSheetOpen}
      />
    </DashboardPage>
  );
}

/** Four numbers, most urgent first. Each opens the page that explains it. */
function StatCards({ overview }: { overview: OverviewData | null }) {
  const needAttention = overview?.needAttention ?? 0;
  const withSpace = overview ? overview.groups - overview.groupsAtCapacity : 0;

  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        href="/dashboard/members?filter=needs-help"
        label={needsHelp.needsHelp.label}
        value={overview?.needsHelp}
        detail="Can’t find a group"
      />
      <StatCard
        href="/dashboard/follow-ups"
        label={`${requestStatuses.pending.label} requests`}
        value={overview?.pendingRequests}
        detail={
          needAttention > 0
            ? `${needAttention} ${needsAttentionAfter(needAttention)}`
            : "None need attention"
        }
        isUrgent={needAttention > 0}
      />
      <StatCard
        href="/dashboard/groups?filter=at-capacity"
        label={`Groups ${groupTerms.atCapacity.label.toLowerCase()}`}
        value={
          overview ? `${overview.groupsAtCapacity} of ${overview.groups}` : undefined
        }
        detail={`${withSpace} ${withSpace === 1 ? "has" : "have"} space`}
      />
      <StatCard
        href="/dashboard/members"
        label="Total members"
        value={overview?.totalPeople}
        detail="See everyone"
      />
    </div>
  );
}

function StatCard({
  href,
  label,
  value,
  detail,
  isUrgent = false,
}: {
  href: string;
  label: string;
  /** Undefined while loading. */
  value: number | string | undefined;
  detail: string;
  isUrgent?: boolean;
}) {
  return (
    <Link
      href={href}
      className="rounded-2xl border bg-card px-6 py-5 shadow-xs/5 outline-none transition-[border-color,box-shadow] hover:border-foreground/25 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <span className="flex items-center justify-between gap-2 font-medium">
        {label}
        <ChevronRightIcon
          aria-hidden
          className="size-4.5 shrink-0 text-muted-foreground"
        />
      </span>
      <span className="mt-3 block font-heading text-4xl font-bold">
        {value ?? "-"}
      </span>
      <span
        className={cn(
          "mt-1 flex items-center gap-1.5 text-sm",
          isUrgent
            ? "font-medium text-destructive-foreground"
            : "text-muted-foreground",
        )}
      >
        {isUrgent ? (
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-destructive" />
        ) : null}
        {value === undefined ? "Loading..." : detail}
      </span>
    </Link>
  );
}

/** Whether the backlog is growing or shrinking, since Monday. */
function ThisWeek({ week }: { week: OverviewData["thisWeek"] | undefined }) {
  const since = startOfPeriod(new Date(), "week").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const stats = [
    [week?.newRequests, "new request", "new requests"],
    [week?.resolved, "request resolved", "requests resolved"],
    [week?.signUps, "new sign-up", "new sign-ups"],
  ] as const;

  return (
    <section
      aria-labelledby="this-week"
      className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border bg-card px-6 py-3.5"
    >
      <div className="w-full sm:w-auto sm:border-r sm:pr-8">
        <h2 id="this-week" className="font-semibold">
          This week so far
        </h2>
        <p className="text-muted-foreground text-sm">Since {since}</p>
      </div>
      {stats.map(([count, one, many]) => (
        <p key={many} className="flex items-baseline gap-2">
          <span className="font-heading text-2xl font-bold">{count ?? "-"}</span>
          <span className="text-muted-foreground text-sm">
            {count === 1 ? one : many}
          </span>
        </p>
      ))}
      {week ? (
        <p className="font-medium text-sm lg:ml-auto">
          {waitingChangeLabel(week.newRequests, week.resolved)}
        </p>
      ) : null}
    </section>
  );
}

/** The people most at risk of falling through: several requests, still open. */
function MostOpenRequests({
  status,
  overview,
  onSelect,
}: {
  status: "loading" | "ready" | "error";
  overview: OverviewData | null;
  onSelect: (id: string) => void;
}) {
  const people = overview?.mostOpen ?? [];
  const signUps = overview?.thisWeek.signUps ?? 0;

  return (
    <CardFrame className="mt-8">
      <CardFrameHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardFrameTitle className="text-lg">Most open requests</CardFrameTitle>
          <CardFrameDescription>
            The people with the most requests still pending.
          </CardFrameDescription>
        </div>
        {overview ? (
          <Link
            href="/dashboard/members"
            className="flex items-center gap-1 rounded-sm font-medium text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {signUps} new {signUps === 1 ? "member" : "members"} this week
            <ChevronRightIcon aria-hidden className="size-4" />
          </Link>
        ) : null}
      </CardFrameHeader>
      <Table variant="card" className="min-w-[760px]">
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Open</TableHead>
            <TableHead>Actioned</TableHead>
            <TableHead>Follow-up</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={6}
                className="py-8 text-center text-muted-foreground"
              >
                {status === "loading"
                  ? "Loading..."
                  : status === "error"
                    ? "We could not load these people. Refresh to try again."
                    : "Nobody has an open request."}
              </TableCell>
            </TableRow>
          ) : (
            people.map((person) => (
              <OpenRequestsRow key={person.id} person={person} onSelect={onSelect} />
            ))
          )}
        </TableBody>
      </Table>
    </CardFrame>
  );
}

function OpenRequestsRow({
  person,
  onSelect,
}: {
  person: Member;
  onSelect: (id: string) => void;
}) {
  const needAttention = person.needsAttentionCount;
  return (
    <TableRow
      className="cursor-pointer hover:bg-accent/50"
      onClick={() => onSelect(person.id)}
    >
      <TableCell>
        <div className="flex items-center gap-3">
          <PersonAvatar
            personId={person.id}
            name={person.name}
            src={person.avatarUrl}
          />
          <span className="font-medium text-foreground">{person.name}</span>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="secondary" size="lg">
          {person.role}
        </Badge>
      </TableCell>
      <TableCell className="font-semibold text-base">
        {person.pendingRequests}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {person.requestCount - person.pendingRequests}
      </TableCell>
      <TableCell>
        {needAttention > 0 ? (
          <span className="flex items-center gap-1.5 font-medium">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-destructive" />
            {needAttention} {needsAttentionAfter(needAttention)}
          </span>
        ) : (
          <span className="text-muted-foreground">None need attention</span>
        )}
      </TableCell>
      <TableCell className="text-right">
        <IconAction
          size="row"
          tooltip="View"
          label={`View ${person.name}`}
          aria-haspopup="dialog"
        >
          <ChevronRightIcon aria-hidden />
        </IconAction>
      </TableCell>
    </TableRow>
  );
}
