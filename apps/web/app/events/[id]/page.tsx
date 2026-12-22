import type { Metadata } from "next";
import { InvitationReader } from "@/components/events/InvitationReader";

export const metadata: Metadata = {
  title: "Event invitation | VineMe",
  description: "Open your event invitation on VineMe.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <section className="sentry-block ph-no-capture mx-auto max-w-2xl px-5 py-8 sm:py-12">
      <h1 className="sr-only">Event invitation</h1>
      <InvitationReader key={id} id={id} />
    </section>
  );
}
