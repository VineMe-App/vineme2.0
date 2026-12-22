"use client";

import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Copy, LockKeyhole, Plus } from "lucide-react";
import { DashboardPage } from "@/components/dashboard/DashboardPage";
import { Invitation } from "@/components/events/Invitation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdmin } from "@/lib/dashboard/admin-context";
import { fetchListings } from "@/lib/dashboard/queries";
import { dashboardOptions } from "@/lib/dashboard/use-dashboard-query";
import {
  listingColumns,
  listingErrorMessage,
  parseDraft,
  ukFields,
  when,
  type Listing,
  type Draft,
} from "@/lib/events/listings";

type Screen =
  | { page: "list" }
  | { page: "edit"; event?: Listing }
  | { page: "review"; event: Listing };
const panel = "rounded-2xl border bg-card p-5 sm:p-6";
const audienceLabel = (event: Listing) =>
  event.audience === "public" ? "Public" : "Church only";

function ShareLink({ id }: { id: string }) {
  const [status, setStatus] = useState("");
  const path = "/events/" + id;
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        new URL(path, window.location.origin).href,
      );
      setStatus("Link copied");
    } catch {
      setStatus("Open the invitation and copy the address from your browser.");
    }
  }
  return (
    <div className="grid gap-3">
      <Button onClick={copy} size="lg">
        <Copy />
        Copy link
      </Button>
      <a
        href={path}
        target="_blank"
        rel="noopener noreferrer"
        className="text-center text-sm underline underline-offset-4"
      >
        Open invitation
      </a>
      <p role="status" className="text-sm">
        {status}
      </p>
    </div>
  );
}

function DraftFields({ event }: { event?: Listing }) {
  const start = event && ukFields(new Date(event.starts_at));
  return (
    <div className={panel + " grid min-w-0 gap-5 text-sm font-medium"}>
      <label className="grid gap-2">
        Event name
        <Input
          size="lg"
          required
          maxLength={120}
          name="title"
          defaultValue={event?.title}
        />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="grid min-w-0 gap-2">
          Event date
          <Input
            nativeInput
            size="lg"
            required
            name="date"
            type="date"
            min={ukFields(new Date()).date}
            defaultValue={start?.date}
          />
        </label>
        <label className="grid min-w-0 gap-2">
          Start time (UK)
          <Input
            nativeInput
            size="lg"
            required
            name="time"
            type="time"
            defaultValue={start?.time}
          />
        </label>
      </div>
      <label className="grid gap-2">
        Venue
        <Input
          size="lg"
          required
          name="venue"
          maxLength={240}
          defaultValue={event?.venue}
        />
      </label>
      <label className="grid gap-2">
        Capacity
        <Input
          nativeInput
          size="lg"
          required
          name="capacity"
          type="number"
          min={1}
          step={1}
          max={2147483647}
          defaultValue={event?.capacity}
        />
      </label>
      <fieldset className="grid gap-3">
        <legend className="mb-3">Who can see this event?</legend>
        <label className="flex gap-3">
          <input
            type="radio"
            name="audience"
            value="church"
            defaultChecked={event?.audience !== "public"}
          />
          Church only
        </label>
        <label className="flex gap-3">
          <input
            type="radio"
            name="audience"
            value="public"
            defaultChecked={event?.audience === "public"}
          />
          Public
        </label>
        <p className="font-normal text-muted-foreground">
          Anyone with a public link can see the venue. Keep private addresses
          and personal details out of public invitations.
        </p>
      </fieldset>
    </div>
  );
}

export default function EventsPage() {
  const admin = useAdmin();
  const { churchName, churchId, homeChurchId, supabase } = admin;
  const client = useQueryClient();
  const options = dashboardOptions(admin, fetchListings);
  const listings = useQuery(options);
  const [screen, setScreen] = useState<Screen>({ page: "list" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function show(next: Screen) {
    setError("");
    setScreen(next);
    window.scrollTo(0, 0);
  }

  async function save(values: Draft | { is_published: boolean }) {
    if (screen.page === "list" || busy) return;
    setBusy(true);
    setError("");
    const current = screen.event;
    try {
      const table = supabase.from("church_event_listings");
      const query = current
        ? table
            .update(values)
            .eq("id", current.id)
            .eq("church_id", churchId)
            .eq("revision", current.revision)
        : table.insert({ ...values, church_id: churchId });
      const { data, error } = await query.select(listingColumns).single();
      if (error) throw error;
      if (!data) throw new Error("Missing saved listing");
      show({ page: "review", event: data as Listing });
    } catch (cause) {
      setError(listingErrorMessage(cause, "save"));
    } finally {
      void client.invalidateQueries({
        queryKey: options.queryKey,
      });
      setBusy(false);
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const draft = parseDraft(new FormData(e.currentTarget));
    if (typeof draft === "string") return setError(draft);
    void save(draft);
  }

  if (churchId !== homeChurchId || !churchName)
    return (
      <DashboardPage>
        <h1 className="text-3xl">Events</h1>
        <p>Switch to your home church to manage its events.</p>
      </DashboardPage>
    );
  const review = screen.page === "review" ? screen.event : null;
  const heading =
    screen.page === "list"
      ? "Events"
      : screen.page === "edit"
        ? screen.event
          ? "Edit draft"
          : "Create a free event"
        : review?.is_published
          ? "Published event"
          : "Review before publishing";
  return (
    <DashboardPage className="sentry-block ph-no-capture">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{churchName}</p>
          <h1 className="font-heading text-3xl sm:text-4xl">{heading}</h1>
        </div>
        {screen.page === "list" ? (
          <Button
            size="lg"
            disabled={!listings.isSuccess}
            onClick={() => show({ page: "edit" })}
          >
            <Plus />
            Create event
          </Button>
        ) : (
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => show({ page: "list" })}
          >
            <ArrowLeft />
            Back to events
          </Button>
        )}
      </div>
      {screen.page === "list" &&
        (listings.isPending ? (
          <p role="status">Loading events…</p>
        ) : listings.isError ? (
          <div className={panel + " grid justify-items-start gap-4"}>
            <p role="alert">{listingErrorMessage(listings.error, "load")}</p>
            <Button
              variant="outline"
              loading={listings.isFetching}
              onClick={() => void listings.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : !listings.data.length ? (
          <div
            className={
              panel + " grid justify-items-center gap-3 py-14 text-center"
            }
          >
            <CalendarDays className="size-10" aria-hidden />
            <h2 className="text-xl font-semibold">No events yet</h2>
            <p className="text-muted-foreground">
              Create a free event and check the invitation before sharing it.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3">
            {listings.data.map((event) => (
              <li
                key={event.id}
                className={
                  panel + " flex flex-wrap items-center justify-between gap-4"
                }
              >
                <div className="min-w-0 wrap-anywhere">
                  <p className="text-sm text-muted-foreground">
                    {event.is_published ? "Published" : "Draft"} ·{" "}
                    {audienceLabel(event)}
                  </p>
                  <h2 className="my-1 text-xl font-semibold">{event.title}</h2>
                  <p className="text-sm">
                    {when(event.starts_at)} · {event.venue}
                  </p>
                </div>
                <Button
                  variant="outline"
                  aria-label={"Review " + event.title}
                  onClick={() => show({ page: "review", event })}
                >
                  {event.is_published ? "View and share" : "Review draft"}
                </Button>
              </li>
            ))}
          </ul>
        ))}
      {screen.page !== "list" && (
        <form
          onSubmit={submit}
          className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]"
        >
          {screen.page === "edit" ? (
            <DraftFields event={screen.event} />
          ) : (
            <Invitation event={{ ...screen.event, host_name: churchName }} />
          )}
          <aside className={panel + " grid min-w-0 gap-5"}>
            <div>
              <p className="text-sm text-muted-foreground">Publishing as</p>
              <h2 className="text-xl font-semibold wrap-anywhere">
                {churchName}
              </h2>
            </div>
            {review ? (
              <>
                <dl className="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
                  <dt>Audience</dt>
                  <dd className="text-right font-semibold">
                    {audienceLabel(review)}
                  </dd>
                  <dt>Capacity</dt>
                  <dd className="text-right font-semibold">
                    {review.capacity}
                  </dd>
                </dl>
                <p className="text-sm">
                  {review.audience === "public"
                    ? "Anyone with the link can see the invitation, including the venue."
                    : "Only signed-in members of your church can see this invitation."}
                </p>
                {review.is_published ? (
                  <>
                    <ShareLink id={review.id} />
                    <Button
                      loading={busy}
                      variant="outline"
                      onClick={() => void save({ is_published: false })}
                    >
                      Unpublish event
                    </Button>
                    <p className="text-sm text-muted-foreground">
                      Unpublishing hides the invitation and lets you edit the
                      draft. Publishing again reactivates the same link.
                    </p>
                  </>
                ) : (
                  <>
                    <Button
                      size="lg"
                      loading={busy}
                      onClick={() => void save({ is_published: true })}
                    >
                      Publish event
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => show({ page: "edit", event: review })}
                    >
                      Edit details
                    </Button>
                  </>
                )}
              </>
            ) : (
              <>
                <p className="flex gap-3 text-sm">
                  <LockKeyhole className="size-5 shrink-0" aria-hidden />
                  Only your church’s administrators can see a draft. Check the
                  invitation before publishing.
                </p>
                <Button size="lg" loading={busy} type="submit">
                  Save draft and review
                </Button>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </aside>
        </form>
      )}
    </DashboardPage>
  );
}
