"use client";

import { PlusIcon } from "lucide-react";
import {
  asSaveError,
  FollowUpConfirm,
  SaveErrorAlert,
} from "@/components/dashboard/FollowUpConfirm";
import { HistoryEntry } from "@/components/dashboard/HistoryEntry";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  getFirstOpenStep,
  getRequestedLabel,
} from "@/lib/dashboard/follow-up-utils";
import {
  ContactActions,
  ContactBlock,
  type ContactRow,
  missingPhoneMessage,
} from "@/components/dashboard/ContactBlock";
import { useAdmin } from "@/lib/dashboard/admin-context";
import { ARCHIVE_REASONS } from "@/lib/dashboard/archive-reasons";
import {
  type FollowUpChange,
  type FollowUpSaveError,
  MAX_NOTE_LENGTH,
  saveClergyNote,
} from "@/lib/dashboard/follow-up-actions";
import { fetchContactPhone } from "@/lib/dashboard/queries";
import type { FollowUp, FollowUpStep } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { stages } from "@/lib/dashboard/terms";

const steps: { id: FollowUpStep; stage: number; label: string }[] = [
  { id: "reachedOut", stage: 1, label: stages.reachedOut.label },
  { id: "invited", stage: 2, label: stages.spokenTo.label },
  { id: "attended", stage: 3, label: stages.attended.label },
];

const archiveReasons = ARCHIVE_REASONS.map((reason) => ({
  label: reason,
  value: reason,
}));

interface FollowUpSheetProps {
  person: FollowUp | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Loads the request again after something saved, or turned out to be out of
   * date. Resolves once what's on screen is current.
   */
  onRefresh: () => Promise<unknown>;
  /** They were added or archived, so the request is no longer pending. */
  onResolved: () => void;
  /** When set, the person's name opens their member drawer. */
  onOpenPerson?: (userId: string) => void;
}

export function FollowUpSheet({
  person,
  open,
  onOpenChange,
  ...handlers
}: FollowUpSheetProps) {
  // Once added or archived, a request leaves the list. Keep showing it while
  // the drawer closes.
  const [shown, setShown] = useState(person);
  if (person && person !== shown) setShown(person);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetPopup className="sm:max-w-lg">
        {shown ? (
          <FollowUpEditor key={shown.id} person={shown} {...handlers} />
        ) : null}
      </SheetPopup>
    </Sheet>
  );
}

function FollowUpEditor({
  person,
  onRefresh,
  onResolved,
  onOpenPerson,
}: Omit<FollowUpSheetProps, "person" | "open" | "onOpenChange"> & {
  person: FollowUp;
}) {
  const admin = useAdmin();
  const [change, setChange] = useState<FollowUpChange | null>(null);
  const [note, setNote] = useState("");
  const [spokenTo, setSpokenTo] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteError, setNoteError] = useState<FollowUpSaveError | null>(null);
  const firstName = person.name.split(" ")[0];
  const [archiveReason, setArchiveReason] = useState(archiveReasons[0]);
  const nextStep = getFirstOpenStep(person);
  const canAddToGroup = Boolean(person.progress.attended);
  const leaderPhones = useLeaderPhones(person.leaders ?? []);
  const contact = {
    name: person.name,
    phone: person.phone,
    state: person.phoneLookedUp ? ("ready" as const) : ("loading" as const),
  };
  const contactMessage = missingPhoneMessage(contact);
  const leaderRows: ContactRow[] = (person.leaders ?? []).map((leader) => ({
    key: leader.id,
    personId: leader.id,
    name: leader.name,
    ...(leaderPhones[leader.id] ?? { phone: "", state: "loading" as const }),
  }));
  const referral = person.referredBy
    ? `Referred by ${person.referredBy}${person.referralNote ? `: “${person.referralNote}”` : ""}`
    : undefined;

  // The tick can be saved on its own.
  const canAddNote = Boolean(note.trim()) || spokenTo;
  const handleAddNote = async () => {
    if (!canAddNote || isSavingNote) return;
    setIsSavingNote(true);
    setNoteError(null);
    try {
      await saveClergyNote(admin, person.id, note, spokenTo);
      setNote("");
      setSpokenTo(false);
      await onRefresh();
    } catch (caught) {
      const failure = asSaveError(caught);
      setNoteError(failure);
      if (failure.isOutOfDate) await onRefresh();
    } finally {
      setIsSavingNote(false);
    }
  };

  return (
    <>
      <SheetHeader>
        {/* Clear of the close button. On phones the buttons drop below the name. */}
        <div className="flex flex-wrap items-center gap-3 pe-8 sm:flex-nowrap">
          <PersonAvatar
            personId={person.userId}
            name={person.name}
            src={person.avatarUrl}
            className="size-12"
            enlargeable
            fallbackClassName="text-sm"
          />
          <div className="min-w-0 flex-1">
            <SheetTitle>
              {onOpenPerson ? (
                <button
                  type="button"
                  onClick={() => onOpenPerson(person.userId)}
                  aria-label={`${person.name}: open their member details`}
                  className="cursor-pointer rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {person.name}
                </button>
              ) : (
                person.name
              )}
            </SheetTitle>
            <SheetDescription>{getRequestedLabel(person)}</SheetDescription>
            {contactMessage ? (
              <p className="text-muted-foreground text-sm">{contactMessage}</p>
            ) : null}
          </div>
          <ContactActions
            row={contact}
            className="max-sm:w-full max-sm:ps-15"
          />
        </div>
      </SheetHeader>

      <SheetPanel>
        <div className="space-y-6">
          {leaderRows.length > 0 ? (
            <ContactBlock
              headingId="sheet-leaders"
              heading={leaderRows.length === 1 ? "Leader" : "Leaders"}
              rows={leaderRows}
              showNumbers={false}
            />
          ) : null}

          <section aria-labelledby="sheet-progress">
            <h3
              id="sheet-progress"
              className="font-medium text-muted-foreground text-sm"
            >
              Where are they?
            </h3>
            <ul className="mt-2 space-y-2">
              {steps.map((step) => {
                const date = person.progress[step.id];
                const isNext = nextStep === step.id;

                return (
                  <li key={step.id}>
                    <label
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm",
                        isNext && "border-primary bg-primary/10",
                      )}
                    >
                      <Checkbox
                        checked={Boolean(date)}
                        onCheckedChange={() =>
                          // Unticking goes back to the stage before.
                          setChange({
                            type: "stage",
                            toStage: date ? step.stage - 1 : step.stage,
                          })
                        }
                      />
                      <span className="flex-1 font-medium">{step.label}</span>
                      {date ? (
                        <span className="text-muted-foreground text-xs">
                          {date}
                        </span>
                      ) : isNext ? (
                        <span className="font-medium text-warning-foreground text-xs">
                          Next step
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">–</span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="sheet-history">
            <h3
              id="sheet-history"
              className="font-medium text-muted-foreground text-sm"
            >
              History
            </h3>
            <ol className="mt-2 space-y-3.5">
              {(person.history ?? []).map((entry, index) => (
                <HistoryEntry
                  key={`${entry.at}-${index}`}
                  entry={
                    entry.kind === "requested"
                      ? { ...entry, detail: referral }
                      : entry
                  }
                />
              ))}
            </ol>
          </section>

          <div className="space-y-3">
            <Field>
              <FieldLabel>Add a note</FieldLabel>
              <div className="flex w-full gap-2">
                <Input
                  name="note"
                  value={note}
                  maxLength={MAX_NOTE_LENGTH}
                  placeholder="Write a note"
                  onChange={(event) => setNote(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleAddNote();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddNote}
                  disabled={!canAddNote}
                  loading={isSavingNote}
                >
                  Add
                </Button>
              </div>
              <FieldDescription>
                This group&rsquo;s leaders can see your note. They won&rsquo;t
                get a notification.
              </FieldDescription>
            </Field>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={spokenTo}
                onCheckedChange={setSpokenTo}
              />
              <span>
                <span className="font-medium">
                  I&rsquo;ve spoken to {firstName}
                </span>
                {spokenTo ? (
                  <span className="block text-muted-foreground text-xs">
                    {(person.stage ?? 0) > 0
                      ? "This restarts the follow-up clock. It doesn’t change where they are."
                      : `They’re still ${stages.notContacted.label}. Tick ${stages.reachedOut.label} above to restart the clock.`}
                  </span>
                ) : null}
              </span>
            </label>
            {noteError ? <SaveErrorAlert error={noteError} /> : null}
          </div>
        </div>
      </SheetPanel>

      <SheetFooter className="flex-col sm:flex-col">
        <Button
          size="xl"
          className="w-full"
          disabled={!canAddToGroup}
          onClick={() => setChange({ type: "add" })}
        >
          <PlusIcon aria-hidden />
          Add to group
        </Button>
        {!canAddToGroup ? (
          <p className="text-muted-foreground text-xs">
            Unlocks once {stages.attended.label} is ticked.
          </p>
        ) : null}
        <Field>
          <FieldLabel>If archiving, why?</FieldLabel>
          <div className="flex w-full gap-2">
            <Select
              items={archiveReasons}
              value={archiveReason}
              onValueChange={(value) => {
                if (value) setArchiveReason(value);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {archiveReasons.map((reason) => (
                  <SelectItem key={reason.value} value={reason}>
                    {reason.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
            <Button
              type="button"
              variant="destructive-outline"
              onClick={() =>
                setChange({ type: "archive", reason: archiveReason.value })
              }
            >
              Archive
            </Button>
          </div>
          <FieldDescription className="sr-only">
            Archiving removes this person from your follow-up list.
          </FieldDescription>
        </Field>
      </SheetFooter>

      <FollowUpConfirm
        person={person}
        change={change}
        onClose={() => setChange(null)}
        onSaved={async (saved) => {
          await onRefresh();
          if (saved.type !== "stage") onResolved();
        }}
        onOutOfDate={() => void onRefresh()}
      />
    </>
  );
}

type PhoneLookup = { phone: string; state: ContactRow["state"] };

/** Looks up each leader's number when the drawer opens, as for the person. */
function useLeaderPhones(leaders: { id: string }[]) {
  const admin = useAdmin();
  const [phones, setPhones] = useState<Record<string, PhoneLookup>>({});
  const ids = leaders.map((leader) => leader.id).join(",");

  useEffect(() => {
    let isMounted = true;
    for (const id of ids ? ids.split(",") : []) {
      fetchContactPhone(admin, id)
        .then((phone) => ({ phone, state: "ready" as const }))
        .catch(() => ({ phone: "", state: "error" as const }))
        .then((lookup) => {
          if (isMounted) setPhones((current) => ({ ...current, [id]: lookup }));
        });
    }
    return () => {
      isMounted = false;
    };
  }, [admin, ids]);

  return phones;
}
