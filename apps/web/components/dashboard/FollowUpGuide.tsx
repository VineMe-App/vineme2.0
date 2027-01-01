"use client";

import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { StageBadge } from "@/components/dashboard/StageBadge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverPopup,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { followUpStates, stageLimits, stages } from "@/lib/dashboard/terms";

const [notContacted, reachedOut, spokenTo, attended] = stageLimits;

const stageMeanings = [
  { label: stages.notContacted.label },
  {
    label: stages.reachedOut.label,
    meaning: "The leader has tried to get in touch.",
  },
  {
    label: stages.spokenTo.label,
    meaning:
      "The leader has spoken to them, in person, by phone or by message.",
  },
  {
    label: stages.attended.label,
    meaning: "They’ve been to the group but haven’t been added yet.",
  },
];

/** The "View guide" button: what pending requests, stages and follow-up states mean. */
export function FollowUpGuide() {
  const needsFirstContact = followUpStates.needsFirstContact.label;

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <InfoIcon aria-hidden />
        View guide
      </PopoverTrigger>
      <PopoverPopup
        align="end"
        className="w-[min(34rem,calc(100vw-2rem))] text-pretty"
      >
        <PopoverTitle className="text-base">How this works</PopoverTitle>
        <div className="mt-4 space-y-5 text-muted-foreground text-sm">
          <GuideSection title="Pending requests">
            <p>
              A pending request is someone who has asked to join a group, or
              been referred to one, and hasn&rsquo;t yet been added to it (or
              archived). The conversation between them and the group leaders is
              still ongoing.
            </p>
          </GuideSection>

          <GuideSection title="Stages">
            <p>Each request is at one of four stages:</p>
            <ul className="space-y-2">
              {stageMeanings.map(({ label, meaning }, stage) => (
                <li key={label} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StageBadge stage={stage} label={label} />
                  {meaning}
                </li>
              ))}
            </ul>
          </GuideSection>

          <GuideSection title="Follow-up states">
            <p>
              Each request also has a follow-up state, which depends on its
              stage and how long it&rsquo;s been waiting. It will either need
              first contact, need attention, or be on track.
            </p>
            <p>
              <Lead>{stages.notContacted.label}:</Lead> if it&rsquo;s been{" "}
              {notContacted.days} days or fewer since the request was made,
              it&rsquo;s marked as &lsquo;{needsFirstContact}&rsquo;. After{" "}
              {notContacted.days} days, it needs attention. This poor soul has
              waited almost a week since showing interest!
            </p>
            <p>
              <Lead>{stages.reachedOut.label}:</Lead> as long as it&rsquo;s been{" "}
              {reachedOut.days} days or fewer since the last update, it&rsquo;s
              on track. We&rsquo;ve done our bit for now and don&rsquo;t want to
              pressure them! After {reachedOut.days} days, it&rsquo;s probably
              time to reach out again, so it needs attention.
            </p>
            <p>
              <Lead>{stages.spokenTo.label}:</Lead> as long as it&rsquo;s been{" "}
              {spokenTo.days} days or fewer since the last update, it&rsquo;s on
              track. After {spokenTo.days} days, we should probably try again,
              so it needs attention.
            </p>
            <p>
              <Lead>{stages.attended.label}:</Lead> hurrah, great news! A request
              can stay pending even after the person has attended. It&rsquo;s on
              track for {attended.days} days after the last update. After that,
              it needs attention again. What happened with this person?
              It&rsquo;s time to reach back out.
            </p>
          </GuideSection>

          <GuideSection title="Closing a request">
            <p>
              Once someone has attended, the leader can add them to the group if
              it&rsquo;s a good fit. That completes their journey, and
              they&rsquo;re no longer a pending request. If it&rsquo;s not the
              right group for them, or we struggle to get in touch with them,
              the leader can archive the request at any point instead. It&rsquo;s
              not the outcome we hoped for, but it means the request was closed
              for a clear reason rather than left hanging. If you&rsquo;re not
              sure yet, leave it pending for now.
            </p>
          </GuideSection>

          <GuideSection title="Updating requests">
            <p>
              Sometimes calendars don&rsquo;t align, or it can take a little
              encouragement to get someone to come along to a group, even if
              they&rsquo;re interested. If leaders update the notes each time
              they contact the individual, the timer resets to show the request
              is on track. A note alone doesn&rsquo;t reset it while a request
              is still at {stages.notContacted.label}: move it to{" "}
              {stages.reachedOut.label} first.
            </p>
            <p>
              Clergy can move, add and archive requests here on a leader&rsquo;s
              behalf, and add their own notes. A clergy note only resets the
              timer if you tick &lsquo;I&rsquo;ve spoken to&rsquo; them. The
              group&rsquo;s leaders can see clergy notes in the app.
            </p>
          </GuideSection>

          <GuideSection title="In short">
            <p>
              The goal is for every request to be on track, and for as few
              requests as possible to be pending. To keep pending requests down,
              we need to get people into groups, or archive their requests when
              it&rsquo;s time to.
            </p>
          </GuideSection>

        </div>
      </PopoverPopup>
    </Popover>
  );
}

function GuideSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Lead({ children }: { children: ReactNode }) {
  return <strong className="font-medium text-foreground">{children}</strong>;
}
