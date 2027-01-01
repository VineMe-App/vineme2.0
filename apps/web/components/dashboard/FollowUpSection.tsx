"use client";

import { ChevronRightIcon, UserPlusIcon } from "lucide-react";
import {
  FollowUpCounts,
  FollowUpStateDot,
} from "@/components/dashboard/FollowUpCounts";
import { IconAction } from "@/components/dashboard/IconAction";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { StageDot } from "@/components/dashboard/StageBadge";
import {
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import {
  compareByUrgency,
  getFollowUpCounts,
  getFollowUpStage,
  stageNumbers,
  type FollowUpStage,
} from "@/lib/dashboard/follow-up-utils";
import { getCardWording } from "@/lib/dashboard/follow-up-wording";
import type { FollowUp, FollowUpCount } from "@/lib/dashboard/types";

export type StageVariant = "followUp" | "attended";

export interface StageMeta {
  id: FollowUpStage;
  title: string;
  variant: StageVariant;
}

interface Actions {
  onSelect: (id: string) => void;
  onAddToGroup: (id: string) => void;
}

/** Pill colour by follow-up state: red and green only mean needs attention and on track. */
const followUpBadge = {
  needs_attention: "error",
  on_track: "success",
  needs_first_contact: "outline",
} as const satisfies Record<FollowUp["followUp"], string>;

function formatRequested(person: FollowUp) {
  return new Date(person.requestedAt).toLocaleDateString("en-GB");
}

/** Leader bars have two lines and stage bars one: the minimum keeps them the same height. */
const accordionBar =
  "min-h-20 items-center rounded-none bg-brand-dark px-5 py-4 text-base text-white hover:bg-brand-dark/95 data-panel-open:bg-[color-mix(in_srgb,var(--brand-dark)_93%,white)] focus-visible:ring-offset-2 [&_svg]:size-5 [&_svg]:opacity-100";

function CountPill({ count }: { count: number }) {
  return (
    <span
      aria-hidden
      className="flex size-7 items-center justify-center rounded-full bg-white font-semibold text-brand-dark text-sm"
    >
      {count}
    </span>
  );
}

/** What a screen reader says for a bar: its name, its total, then each state. */
function barLabel(name: string, total: number, counts: FollowUpCount[]) {
  return [
    name,
    `${total} ${total === 1 ? "person" : "people"}`,
    ...counts.map(({ count, label }) => `${count} ${label}`),
  ].join(", ");
}

/**
 * The person cards for one set of people, as in the mobile requests tab. They
 * always sit under a stage heading, so they don't repeat the stage.
 */
export function FollowUpCards({
  people,
  variant,
  groupLabel = "group",
  onSelect,
  onAddToGroup,
}: Actions & {
  people: FollowUp[];
  variant: StageVariant;
  /** Which line sits under "Requested at": the group, or nothing. */
  groupLabel?: "group" | "none";
}) {
  if (people.length === 0) {
    return (
      <p className="rounded-xl bg-card px-4 py-6 text-center text-muted-foreground">
        Nobody is at this stage right now.
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {people.map((person) => (
        <li
          key={person.id}
          className="flex cursor-pointer items-center gap-4 rounded-2xl bg-card p-3 shadow-xs/5 transition-shadow hover:shadow-md"
          onClick={() => onSelect(person.id)}
        >
          <PersonAvatar
            personId={person.userId}
            name={person.name}
            src={person.avatarUrl}
            className="size-14"
            fallbackClassName="text-base"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-foreground text-sm">{person.name}</p>
            <p className="text-muted-foreground text-sm">
              Requested at {formatRequested(person)}
            </p>
            {groupLabel === "group" ? (
              <p className="truncate text-muted-foreground text-xs">
                {person.group}
              </p>
            ) : null}
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge
                variant={followUpBadge[person.followUp]}
                className="gap-1.5 px-1.5"
              >
                <FollowUpStateDot state={person.followUp} />
                {getCardWording(person)}
              </Badge>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {variant === "attended" ? (
              <IconAction
                tooltip="Add to group"
                label={`Add ${person.name} to ${person.group}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onAddToGroup(person.id);
                }}
              >
                <UserPlusIcon aria-hidden />
              </IconAction>
            ) : null}
            <IconAction
              tooltip="View"
              label={`View ${person.name}`}
              aria-haspopup="dialog"
            >
              <ChevronRightIcon aria-hidden />
            </IconAction>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One stage of the follow-up journey, as a dark accordion bar of person cards. */
export function FollowUpSection({
  stage,
  title,
  people,
  variant,
  onSelect,
  onAddToGroup,
}: Actions & {
  /** Also the accordion value. */
  stage: FollowUpStage;
  title: string;
  people: FollowUp[];
  variant: StageVariant;
}) {
  const counts = getFollowUpCounts(people);

  return (
    <AccordionItem
      value={stage}
      className="overflow-hidden rounded-2xl border-0 bg-muted"
    >
      <AccordionTrigger
        className={accordionBar}
        aria-label={barLabel(title, people.length, counts)}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2.5 font-heading text-lg font-semibold">
            <StageDot stage={stageNumbers[stage]} onDark className="size-3" />
            {title}
          </span>
          <FollowUpCounts counts={counts} className="mt-1 sm:hidden" />
        </span>
        <FollowUpCounts counts={counts} className="hidden sm:flex" />
        <CountPill count={people.length} />
      </AccordionTrigger>

      <AccordionPanel className="p-4 text-foreground">
        <FollowUpCards
          people={people}
          variant={variant}
          onSelect={onSelect}
          onAddToGroup={onAddToGroup}
        />
      </AccordionPanel>
    </AccordionItem>
  );
}

/** One group leader, with their people split by stage underneath. */
export function FollowUpLeaderSection({
  value,
  leader,
  people,
  stages,
  onSelect,
  onAddToGroup,
}: Actions & {
  value: string;
  leader: string;
  people: FollowUp[];
  stages: StageMeta[];
}) {
  const counts = getFollowUpCounts(people);
  const groups = [...new Set(people.map((person) => person.group))].sort();

  return (
    <AccordionItem
      value={value}
      className="overflow-hidden rounded-2xl border-0 bg-muted"
    >
      <AccordionTrigger
        className={accordionBar}
        aria-label={barLabel(leader, people.length, counts)}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-heading text-lg font-semibold">
            {leader}
          </span>
          <span className="block truncate font-normal text-sm text-white/70">
            {groups.join(" · ")}
          </span>
          <FollowUpCounts counts={counts} className="mt-1 sm:hidden" />
        </span>
        <FollowUpCounts counts={counts} className="hidden sm:flex" />
        <CountPill count={people.length} />
      </AccordionTrigger>

      <AccordionPanel className="space-y-5 p-4 text-foreground">
        {stages.map((stage) => {
          const stagePeople = people
            .filter((person) => getFollowUpStage(person) === stage.id)
            .sort(compareByUrgency);
          if (stagePeople.length === 0) return null;

          return (
            <section key={stage.id} aria-label={stage.title}>
              <h3 className="mb-3 flex items-center gap-2 border-input border-b pb-2 font-heading font-semibold text-foreground text-lg">
                <StageDot stage={stageNumbers[stage.id]} className="mr-0.5 size-3" />
                {stage.title}
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-card px-1.5 text-xs">
                  {stagePeople.length}
                </span>
              </h3>
              <FollowUpCards
                people={stagePeople}
                variant={stage.variant}
                onSelect={onSelect}
                onAddToGroup={onAddToGroup}
              />
            </section>
          );
        })}
      </AccordionPanel>
    </AccordionItem>
  );
}
