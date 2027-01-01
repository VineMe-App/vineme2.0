"use client";

import { PhoneIcon } from "lucide-react";
import { IconAction } from "@/components/dashboard/IconAction";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { formatPhone, phoneDigits } from "@/lib/dashboard/phone";
import { cn } from "@/lib/utils";

export interface ContactRow {
  /** Stable key, e.g. the person's id. */
  key: string;
  /** The person's `users.id`, for their avatar colour. */
  personId?: string;
  name: string;
  avatarUrl?: string | null;
  phone: string;
  state: "loading" | "ready" | "error";
}

const phoneMessages = {
  loading: "Looking up their number...",
  error: "We could not look up their number.",
  none: "No phone number on file.",
} as const;

/**
 * The contact cards shared by the follow-up and member drawers: one card per
 * person, with their number, Call and WhatsApp. Room for email (DATA-4).
 * `showNumbers={false}` leaves the number to the two buttons.
 */
export function ContactBlock({
  headingId,
  heading = "Contact",
  rows,
  showNumbers = true,
}: {
  headingId: string;
  heading?: string;
  rows: ContactRow[];
  showNumbers?: boolean;
}) {
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="font-medium text-muted-foreground text-sm">
        {heading}
      </h3>
      <ul className="mt-2 space-y-2">
        {rows.map((row) => (
          <li key={row.key}>
            <ContactCard row={row} showNumber={showNumbers} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Why there are no Call and WhatsApp buttons, or null when there are. */
export function missingPhoneMessage(
  row: Pick<ContactRow, "phone" | "state">,
): string | null {
  if (row.state !== "ready") return phoneMessages[row.state];
  return row.phone ? null : phoneMessages.none;
}

function ContactCard({
  row,
  showNumber,
}: {
  row: ContactRow;
  showNumber: boolean;
}) {
  const detail =
    missingPhoneMessage(row) ?? (showNumber ? formatPhone(row.phone) : null);
  return (
    <div className="flex items-center gap-3 rounded-xl border p-[11px]">
      <PersonAvatar
        personId={row.personId}
        name={row.name}
        src={row.avatarUrl}
        className="size-10"
        enlargeable
        fallbackClassName="text-sm"
      />
      <div className="min-w-0 flex-1 text-sm">
        <p className="truncate font-semibold">{row.name}</p>
        {detail ? <p className="text-muted-foreground">{detail}</p> : null}
      </div>
      <ContactActions row={row} />
    </div>
  );
}

/** Call and WhatsApp for one person, or nothing without a number. */
export function ContactActions({
  row,
  className,
}: {
  row: Pick<ContactRow, "name" | "phone" | "state">;
  className?: string;
}) {
  if (missingPhoneMessage(row)) return null;
  const digits = phoneDigits(row.phone);

  return (
    <div className={cn("flex shrink-0 gap-3", className)}>
      <IconAction
        tooltip="Call"
        label={`Call ${row.name}`}
        render={<a href={`tel:+${digits}`} />}
      >
        <PhoneIcon aria-hidden />
      </IconAction>
      <IconAction
        tooltip="WhatsApp"
        label={`WhatsApp ${row.name}`}
        render={
          <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" />
        }
      >
        <WhatsAppIcon />
      </IconAction>
    </div>
  );
}

/** WhatsApp's own mark, in its own green. */
function WhatsAppIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 opacity-100" fill="#25D366">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}
