"use client";

import { usePageState } from "@/lib/dashboard/session";
import { usePageLoader } from "@/components/dashboard/DashboardLoader";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { MemberSheet } from "@/components/dashboard/MemberSheet";
import { MemberTableRow } from "@/components/dashboard/MemberTableRow";
import { Button } from "@/components/ui/button";
import {
  CardFrame,
  CardFrameDescription,
  CardFrameHeader,
  CardFrameTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchMembers } from "@/lib/dashboard/queries";
import type { Member } from "@/lib/dashboard/types";
import { useDashboardQuery } from "@/lib/dashboard/use-dashboard-query";
import { cn } from "@/lib/utils";
import { DashboardPage } from "@/components/dashboard/DashboardPage";
import { needsHelp, outcomes, people } from "@/lib/dashboard/terms";

const PAGE_SIZE = 25;
const NEW_WINDOW_DAYS = 30;

type Option = { label: string; value: string };

/**
 * The card filters, as they appear in the address (`?filter=needs-help`), so
 * Overview and other pages can link straight to them.
 */
const memberFilters = {
  connected: (m: Member) => m.outcome === "connected",
  "not-yet-connected": (m: Member) => m.outcome === "not_yet_connected",
  archived: (m: Member) => m.outcome === "archived",
  "no-requests": (m: Member) => m.outcome === "no_requests",
  "needs-help": (m: Member) => m.needsHelp,
  new: (m: Member) => m.isNew,
} satisfies Record<string, (m: Member) => boolean>;

type MemberFilter = keyof typeof memberFilters;

function isMemberFilter(value: string | null): value is MemberFilter {
  return value !== null && value in memberFilters;
}

const filterLabels: Record<MemberFilter, string> = {
  connected: outcomes.connected.label,
  "not-yet-connected": outcomes.notYetConnected.label,
  archived: outcomes.archived.label,
  "no-requests": outcomes.noRequests.label,
  "needs-help": needsHelp.needsHelp.label,
  new: `New in ${NEW_WINDOW_DAYS} days`,
};

const roles = [
  people.admin.label,
  people.leader.label,
  people.newcomer.label,
  people.existingMember.label,
];

const sortOptions: Option[] = [
  { label: "Newest first", value: "newest" },
  { label: "Oldest first", value: "oldest" },
  { label: "Most open requests", value: "open" },
  { label: "Name A to Z", value: "name" },
];

const sorters: Record<string, (a: Member, b: Member) => number> = {
  newest: (a, b) => b.joinedAt.localeCompare(a.joinedAt),
  oldest: (a, b) => a.joinedAt.localeCompare(b.joinedAt),
  open: (a, b) =>
    b.pendingRequests - a.pendingRequests || a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name),
};

export default function MembersPage() {
  // useSearchParams needs a Suspense boundary on prerendered pages.
  return (
    <Suspense fallback={null}>
      <Members />
    </Suspense>
  );
}

function Members() {
  const result = useDashboardQuery(fetchMembers);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filterParam = searchParams.get("filter");
  const filter: MemberFilter | null = isMemberFilter(filterParam)
    ? filterParam
    : null;
  const members = useMemo(() => result.data ?? [], [result.data]);

  const [query, setQuery] = usePageState("members.query", "");
  const [role, setRole] = usePageState<string>("members.role", "all");
  const [groupFilter, setGroupFilter] = usePageState<Option>("members.groupFilter", {
    label: "All groups",
    value: "all",
  });
  const [sort, setSort] = usePageState<Option>("members.sort", sortOptions[0]);
  const [visibleCount, setVisibleCount] = usePageState("members.visibleCount", PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const selectedMember =
    members.find((member) => member.id === selectedId) ?? null;
  const handleSelect = (id: string) => {
    setSelectedId(id);
    setIsSheetOpen(true);
  };

  const counts = useMemo(() => {
    const tally = Object.fromEntries(
      Object.entries(memberFilters).map(([key, test]) => [
        key,
        members.filter(test).length,
      ]),
    ) as Record<MemberFilter, number>;
    return { ...tally, all: members.length };
  }, [members]);
  // People whose requests don't fit an outcome (added or left without ever
  // reaching Attended), so the four outcome cards don't quite add up.
  const checkData = members.filter((m) => m.outcome === "check_data").length;

  const groupOptions: Option[] = useMemo(() => {
    const names = [...new Set(members.flatMap((m) => m.groups))].sort((a, b) =>
      a.localeCompare(b),
    );
    return [
      { label: "All groups", value: "all" },
      ...names.map((name) => ({ label: name, value: name })),
    ];
  }, [members]);

  const needle = query.trim().toLowerCase();
  const filtered = members
    .filter(
      (member) =>
        (!filter || memberFilters[filter](member)) &&
        (role === "all" || member.role === role) &&
        (groupFilter.value === "all" ||
          member.groups.includes(groupFilter.value)) &&
        (!needle ||
          [member.name, member.role, member.status, ...member.groups].some(
            (value) => value.toLowerCase().includes(needle),
          )),
    )
    .sort(sorters[sort.value]);
  const visible = filtered.slice(0, visibleCount);

  const hasFilters =
    filter !== null ||
    role !== "all" ||
    groupFilter.value !== "all" ||
    needle !== "";

  const setFilter = (next: MemberFilter | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set("filter", next);
    else params.delete("filter");
    const search = params.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, {
      scroll: false,
    });
    setVisibleCount(PAGE_SIZE);
  };

  const clearFilters = () => {
    setQuery("");
    setFilter(null);
    setRole("all");
    setGroupFilter({ label: "All groups", value: "all" });
    setVisibleCount(PAGE_SIZE);
  };

  // Any filter change returns to the first page of results.
  const changeFilter = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setVisibleCount(PAGE_SIZE);
  };

  const card = (key: MemberFilter) => ({
    id: key,
    label: filterLabels[key],
    count: counts[key],
    isActive: filter === key,
    onClick: () => setFilter(filter === key ? null : key),
  });
  const outcomeCards = (
    ["connected", "not-yet-connected", "archived", "no-requests"] as const
  ).map(card);
  const overlapCards = (["needs-help", "new"] as const).map(card);

  const isReady = result.status === "ready";

  const loader = usePageLoader(result.status === "loading", "Loading members");
  if (loader) return loader;

  return (
    <DashboardPage>
      <h1 className="font-heading text-3xl font-bold sm:text-4xl">Members</h1>
      <p className="mt-2 text-muted-foreground">
        Everyone connected to your church on VineMe. Select a number to filter.
      </p>

      <div className="mt-8 flex flex-wrap items-stretch gap-3">
        <StatCard
          label="All members"
          count={counts.all}
          isReady={isReady}
          isActive={filter === null}
          onClick={() => setFilter(null)}
        />
        <span aria-hidden className="self-center text-muted-foreground">
          =
        </span>
        {outcomeCards.map(({ id, ...stat }, index) => (
          <div key={id} className="flex items-stretch gap-3">
            {index > 0 ? (
              <span aria-hidden className="self-center text-muted-foreground">
                +
              </span>
            ) : null}
            <StatCard {...stat} isReady={isReady} />
          </div>
        ))}
        <div className="flex items-stretch gap-3 border-l pl-3 sm:ml-auto">
          {overlapCards.map(({ id, ...stat }) => (
            <StatCard key={id} {...stat} isReady={isReady} dashed />
          ))}
        </div>
      </div>
      {isReady && checkData > 0 ? (
        <p className="mt-2 text-muted-foreground text-xs">
          {checkData} {checkData === 1 ? "person has" : "people have"} a
          request that was added or left without reaching Attended, so{" "}
          {checkData === 1 ? "isn’t" : "aren’t"} in these four.
        </p>
      ) : null}

      <CardFrame className="mt-6">
        <CardFrameHeader>
          <CardFrameTitle>
            {filter ? filterLabels[filter] : "All members"}
          </CardFrameTitle>
          <CardFrameDescription>
            {result.status === "error"
                ? "We could not load your members. Refresh to try again."
                : `${filtered.length} of ${members.length} people`}
          </CardFrameDescription>
        </CardFrameHeader>

        <div className="space-y-3 px-6 pb-4">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                className="[&_input]:ps-9"
                type="search"
                name="member-search"
                aria-label="Search members"
                placeholder="Search by name, group, role or stage"
                value={query}
                onChange={(event) =>
                  changeFilter(setQuery)(event.target.value)
                }
              />
            </div>
            <div className="flex gap-3">
              <Select
                items={groupOptions}
                value={groupFilter}
                onValueChange={(value) => {
                  if (value) changeFilter(setGroupFilter)(value);
                }}
              >
                <SelectTrigger aria-label="Filter by group" className="min-w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {groupOptions.map((option) => (
                    <SelectItem key={option.value} value={option}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
              <Select
                items={sortOptions}
                value={sort}
                onValueChange={(value) => {
                  if (value) setSort(value);
                }}
              >
                <SelectTrigger aria-label="Sort members" className="min-w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {sortOptions.map((option) => (
                    <SelectItem key={option.value} value={option}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-sm">Role</span>
            {["all", ...roles].map((option) => (
              <Button
                key={option}
                size="sm"
                variant={role === option ? "default" : "outline"}
                aria-pressed={role === option}
                onClick={() => changeFilter(setRole)(option)}
              >
                {option === "all" ? "Any" : option}
              </Button>
            ))}
            {hasFilters ? (
              <Button size="sm" variant="link" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>

        <Table variant="card" className="min-w-[880px]">
          <TableHeader>
            <TableRow>
              <TableHead>{people.signedUp.label}</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Groups</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-muted-foreground"
                >
                  {!isReady
                    ? "We could not load your members."
                    : members.length === 0
                      ? "No members yet."
                      : "No members match these filters."}
                  {isReady && members.length > 0 && hasFilters ? (
                    <Button
                      size="sm"
                      variant="link"
                      className="ms-1"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ) : (
              visible.map((member) => (
                <MemberTableRow
                  key={member.id}
                  member={member}
                  onSelect={handleSelect}
                  showJoined
                  isNew={member.isNew}
                />
              ))
            )}
          </TableBody>
        </Table>

        {filtered.length > visible.length ? (
          <div className="flex items-center justify-center gap-3 px-6 py-4">
            <span className="text-muted-foreground text-sm">
              Showing {visible.length} of {filtered.length}
            </span>
            <Button
              variant="outline"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              Show {Math.min(PAGE_SIZE, filtered.length - visible.length)} more
            </Button>
          </div>
        ) : null}
      </CardFrame>

      <MemberSheet
        member={selectedMember}
        open={isSheetOpen}
        onOpenChange={setIsSheetOpen}
      />
    </DashboardPage>
  );
}

function StatCard({
  label,
  count,
  isReady,
  isActive,
  onClick,
  dashed = false,
}: {
  label: string;
  count: number;
  isReady: boolean;
  isActive: boolean;
  onClick: () => void;
  dashed?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onClick}
      className={cn(
        "min-w-28 rounded-2xl border bg-card p-4 text-left shadow-xs/5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        dashed && "border-dashed",
        isActive && "border-primary border-solid bg-accent ring-1 ring-primary",
      )}
    >
      <p className="font-heading text-3xl font-bold text-foreground">
        {isReady ? count : "-"}
      </p>
      <p className="mt-1 text-muted-foreground text-sm">{label}</p>
    </button>
  );
}
