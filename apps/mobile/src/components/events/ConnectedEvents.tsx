import React from 'react';
import type { ChurchCalendarEntry } from '@vineme/shared';
import { useChurchCalendar } from '@/hooks/useChurchCalendar';
import { EventDemoProvider, type CalendarEvent } from './demo/EventDemo';

function toEvent(entry: ChurchCalendarEntry): CalendarEvent {
  const start = new Date(entry.starts_at);
  const timeZone = 'Europe/London';
  return {
    id: entry.listing_id,
    title: entry.title,
    venue: entry.venue,
    host: entry.host_name,
    description: entry.audience === 'church' ? 'Church only' : 'Public',
    date: start.toLocaleDateString('en-GB', {
      timeZone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
    time:
      start.toLocaleTimeString('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
      }) + ' (UK)',
    artwork: require('./demo/assets/prayer.png'),
    codes: entry.ticket_codes,
    remaining: entry.remaining,
    started: start.getTime() <= Date.now(),
  };
}

export function ConnectedEvents({
  accountId,
  children,
}: React.PropsWithChildren<{ accountId: string }>) {
  const { calendar, booking } = useChurchCalendar(accountId);
  return (
    <EventDemoProvider
      source={{
        events: (calendar.data ?? []).map(toEvent),
        loading: calendar.isPending,
        unavailable: calendar.isError,
        refreshing: calendar.isRefetching,
        refresh: () => void calendar.refetch(),
        saving: booking.isPending,
        book: (id, quantity) => booking.mutateAsync({ id, quantity }),
      }}
    >
      {children}
    </EventDemoProvider>
  );
}
