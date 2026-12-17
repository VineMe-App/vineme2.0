"use client";

import { Button } from "@/components/ui/button";
import { formatPhone, phoneDigits } from "@/lib/dashboard/phone";

export interface ContactRow {
  /** Stable key, e.g. the person's id. */
  key: string;
  /** Shown above the number, e.g. "Leader: Lee Leader". Leave out for the drawer's own person. */
  label?: string;
  phone: string;
  state: "loading" | "ready" | "error";
}

/**
 * The contact block shared by the follow-up and member drawers: one row per
 * person, each with a formatted number, Call and WhatsApp. Room for email
 * (DATA-4) on each row.
 */
export function ContactBlock({
  headingId,
  rows,
}: {
  headingId: string;
  rows: ContactRow[];
}) {
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="font-medium text-muted-foreground text-sm">
        Contact
      </h3>
      <ul className="mt-1 space-y-4">
        {rows.map((row) => (
          <li key={row.key}>
            {row.label ? (
              <p className="font-medium text-foreground text-sm">{row.label}</p>
            ) : null}
            <ContactNumber row={row} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ContactNumber({ row }: { row: ContactRow }) {
  if (row.state === "loading") {
    return <p className="mt-1 text-muted-foreground">Looking up their number...</p>;
  }
  if (row.state === "error") {
    return (
      <p className="mt-1 text-muted-foreground">
        We could not look up their number.
      </p>
    );
  }
  if (!row.phone) {
    return <p className="mt-1 text-muted-foreground">No phone number on file.</p>;
  }

  const digits = phoneDigits(row.phone);
  return (
    <>
      <p className="mt-1 font-medium">{formatPhone(row.phone)}</p>
      <div className="mt-2 flex gap-2">
        <Button variant="outline" render={<a href={`tel:+${digits}`} />}>
          Call
        </Button>
        <Button
          variant="outline"
          render={
            <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" />
          }
        >
          WhatsApp
        </Button>
      </div>
    </>
  );
}
