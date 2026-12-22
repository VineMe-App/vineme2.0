import type { EventInvitation } from "@vineme/shared";
import { CalendarDays, Church, MapPin } from "lucide-react";
import Image from "next/image";
import { when } from "@/lib/events/listings";

export function Invitation({ event }: { event: EventInvitation }) {
  return (
    <article className="overflow-hidden rounded-3xl border border-brand-dark/10 bg-white text-brand-dark">
      <Image
        src="/images/event-invitation.png"
        alt=""
        width={760}
        height={400}
        className="aspect-[1.9] w-full object-cover"
        unoptimized
      />
      <div className="space-y-5 p-5 sm:p-8">
        <div>
          <p className="mb-2 text-sm font-bold">
            {event.audience === "church" ? "Church only" : "Public"} · Free
            entry
          </p>
          <h2 className="text-3xl font-extrabold tracking-tight wrap-anywhere sm:text-4xl">
            {event.title}
          </h2>
          <p className="mt-3 flex items-start gap-3 wrap-anywhere">
            <Church aria-hidden className="mt-0.5 size-5 shrink-0" />
            Hosted by {event.host_name}
          </p>
        </div>
        <div className="space-y-4 border-t border-brand-dark/10 pt-5">
          <p className="flex items-start gap-3">
            <CalendarDays aria-hidden className="mt-0.5 size-5 shrink-0" />
            <time dateTime={event.starts_at}>{when(event.starts_at)}</time>
          </p>
          <p className="flex items-start gap-3 wrap-anywhere">
            <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" />
            {event.venue}
          </p>
        </div>
      </div>
    </article>
  );
}
