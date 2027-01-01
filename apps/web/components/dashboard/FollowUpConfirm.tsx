"use client";

import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useAdmin } from "@/lib/dashboard/admin-context";
import {
  type FollowUpChange,
  FollowUpSaveError,
  MAX_NOTE_LENGTH,
  saveFollowUpChange,
} from "@/lib/dashboard/follow-up-actions";
import { stageTerm } from "@/lib/dashboard/terms";
import type { FollowUp } from "@/lib/dashboard/types";

const names = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** Whose behalf the admin is acting on, in one sentence. */
function onBehalfOf(person: FollowUp, adminId: string): string {
  const leaders = person.leaders ?? [];
  if (leaders.some((leader) => leader.id === adminId)) {
    return `You're updating this as a leader of ${person.group}.`;
  }
  if (leaders.length === 0) {
    return `${person.group} has no leader yet, so you're updating this as clergy.`;
  }
  return `You're updating this on behalf of ${names.format(leaders.map((leader) => leader.name))}.`;
}

/** The question, the button, and the message the person gets, if any. */
function wording(person: FollowUp, change: FollowUpChange) {
  switch (change.type) {
    case "stage": {
      const { label } = stageTerm(change.toStage);
      const isBack = change.toStage < (person.stage ?? 0);
      return {
        title: `Move ${person.name} ${isBack ? "back " : ""}to ${label}?`,
        button: isBack ? "Move back" : `Move to ${label}`,
      };
    }
    case "add":
      return {
        title: `Add ${person.name} to ${person.group}?`,
        button: "Add to group",
        message:
          "They'll get a message in the app saying you approved their request.",
      };
    case "archive":
      return {
        title: `Archive ${person.name}'s request?`,
        button: "Archive",
        message: `They'll get a message in the app saying you declined their request to join ${person.group}.`,
      };
  }
}

/**
 * Checks before an admin changes a request for its leader, with an optional
 * note. Nothing changes without it. Opened from the follow-up drawer, render it
 * inside the drawer, so the two dialogs nest.
 */
export function FollowUpConfirm({
  person,
  change,
  onClose,
  onSaved,
  onOutOfDate,
}: {
  person: FollowUp | null;
  /** The change to confirm, or null when closed. */
  change: FollowUpChange | null;
  onClose: () => void;
  /** Runs after saving and before closing, so what's behind is up to date. */
  onSaved: (change: FollowUpChange) => Promise<void> | void;
  /** The request changed while they were looking, so load it again. */
  onOutOfDate: () => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  // Kept while the dialog closes, so it doesn't empty as it fades.
  const [shown, setShown] = useState<{
    person: FollowUp;
    change: FollowUpChange;
  } | null>(null);
  if (person && change && shown?.change !== change) {
    setShown({ person, change });
  }

  return (
    <Dialog
      open={Boolean(person && change)}
      onOpenChange={(open) => {
        if (!open && !isSaving) onClose();
      }}
    >
      <DialogPopup>
        {shown ? (
          <ConfirmForm
            key={`${shown.person.id}-${JSON.stringify(shown.change)}`}
            {...shown}
            isSaving={isSaving}
            setIsSaving={setIsSaving}
            onClose={onClose}
            onSaved={onSaved}
            onOutOfDate={onOutOfDate}
          />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}

function ConfirmForm({
  person,
  change,
  isSaving,
  setIsSaving,
  onClose,
  onSaved,
  onOutOfDate,
}: {
  person: FollowUp;
  change: FollowUpChange;
  isSaving: boolean;
  setIsSaving: (isSaving: boolean) => void;
  onClose: () => void;
  onSaved: (change: FollowUpChange) => Promise<void> | void;
  onOutOfDate: () => void;
}) {
  const admin = useAdmin();
  const [note, setNote] = useState("");
  const [error, setError] = useState<FollowUpSaveError | null>(null);
  const { title, button, message } = wording(person, change);

  const handleConfirm = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await saveFollowUpChange(admin, person, change, note);
      await onSaved(change);
      onClose();
    } catch (caught) {
      const failure = asSaveError(caught);
      setError(failure);
      if (failure.isOutOfDate) onOutOfDate();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {onBehalfOf(person, admin.userId)}
          {message ? ` ${message}` : null}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <Field>
          <FieldLabel>Add a note (optional)</FieldLabel>
          <Textarea
            name="confirm-note"
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            onChange={(event) => setNote(event.target.value)}
          />
          <FieldDescription>
            This group&rsquo;s leaders can see your note.
          </FieldDescription>
        </Field>
        {error ? <SaveErrorAlert error={error} /> : null}
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={isSaving}>
          {error?.isOutOfDate ? "Close" : "Cancel"}
        </Button>
        {error?.isOutOfDate ? null : (
          <Button
            variant={change.type === "archive" ? "destructive" : "default"}
            loading={isSaving}
            onClick={handleConfirm}
          >
            {button}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

export function asSaveError(caught: unknown): FollowUpSaveError {
  return caught instanceof FollowUpSaveError
    ? caught
    : new FollowUpSaveError(
        "We could not save that",
        "Check your connection and try again.",
      );
}

export function SaveErrorAlert({ error }: { error: FollowUpSaveError }) {
  return (
    <Alert variant="error">
      <AlertTitle>{error.title}</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  );
}
