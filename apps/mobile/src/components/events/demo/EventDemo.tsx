import React, { createContext, useContext, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  description: string;
  artwork: ImageSourcePropType;
  codes: (ImageSourcePropType | string)[];
  remaining?: number;
  host?: string;
  started?: boolean;
};

// Bundled sample codes contain only "VineMe demo only", the event key and
// ticket number. The prototype never issues credentials or calls a service.
export const demoEvents: CalendarEvent[] = [
  {
    id: 'sunset',
    title: 'Songs at Sunset',
    date: 'Friday 11 June 2027',
    time: '7 – 9 pm',
    venue: 'Riverside Chapel',
    description:
      'Come for acoustic worship and prayer by the river. Tea on the terrace starts at 6.30 pm.',
    artwork: require('./assets/sunset.png'),
    codes: [
      require('./assets/sunset-1.png'),
      require('./assets/sunset-2.png'),
      require('./assets/sunset-3.png'),
      require('./assets/sunset-4.png'),
    ],
  },
  {
    id: 'lunch',
    title: 'Sunday lunch',
    date: 'Sunday 13 June 2027',
    time: '12.30 – 2 pm',
    venue: 'The Parish Hall',
    description:
      'Stay for soup and fresh bread after the service. We’ll introduce you to someone if you’re new.',
    artwork: require('./assets/lunch.png'),
    codes: [],
  },
  {
    id: 'prayer',
    title: 'A day of prayer',
    date: 'Saturday 19 June 2027',
    time: '10 am – 4 pm',
    venue: 'The Walled Garden',
    description:
      'Take time for guided prayer, a walk in the garden and lunch together.',
    artwork: require('./assets/prayer.png'),
    codes: [
      require('./assets/prayer-1.png'),
      require('./assets/prayer-2.png'),
      require('./assets/prayer-3.png'),
      require('./assets/prayer-4.png'),
    ],
  },
];

export function tickets(n: number) {
  return n === 1 ? '1 ticket' : `${n} tickets`;
}

export type CalendarSource = {
  events: CalendarEvent[];
  loading: boolean;
  unavailable: boolean;
  refreshing: boolean;
  refresh: () => void;
  saving: boolean;
  book: (id: string, quantity: number) => Promise<string[]>;
};

export function maxTickets(event: CalendarEvent) {
  return Math.min(4, event.remaining ?? event.codes.length);
}

// Only keep IDs in navigation state. A withdrawn event or a changed
// session must not leave stale venue details or QR codes on the screen.
type Screen =
  | { page: 'upcoming' }
  | { page: 'details'; id: string }
  | { page: 'wallet'; id?: string; index: number };

function useCalendarState(source?: CalendarSource) {
  const [samples, setSamples] = useState<Record<string, number>>({});
  const [screen, setScreen] = useState<Screen>({ page: 'upcoming' });
  const [error, setError] = useState('');
  const events = source?.events ?? demoEvents;
  const bookings: Record<string, number> = source
    ? Object.fromEntries(events.map((event) => [event.id, event.codes.length]))
    : samples;
  const booked = events.filter((event) => bookings[event.id]);
  function navigate(next: Screen) {
    setError('');
    setScreen(next);
  }
  function showTickets(event?: CalendarEvent, index = 0) {
    navigate({ page: 'wallet', id: event?.id, index });
  }
  async function reserve(event: CalendarEvent, quantity: number) {
    if (
      source?.saving ||
      bookings[event.id] ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > maxTickets(event)
    )
      return;
    setError('');
    if (source) {
      try {
        await source.book(event.id, quantity);
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : 'Please check My tickets and try again.'
        );
        return;
      }
    } else {
      setSamples((current) => ({ ...current, [event.id]: quantity }));
    }
    showTickets(event);
  }
  function reset() {
    setSamples({});
    navigate({ page: 'upcoming' });
  }
  return {
    source,
    events,
    error,
    bookings,
    booked,
    screen,
    navigate,
    showTickets,
    reserve,
    reset,
  };
}

const EventDemoContext = createContext<ReturnType<
  typeof useCalendarState
> | null>(null);

export function EventDemoProvider({
  children,
  source,
}: React.PropsWithChildren<{ source?: CalendarSource }>) {
  const value = useCalendarState(source);
  return (
    <EventDemoContext.Provider value={value}>
      {children}
    </EventDemoContext.Provider>
  );
}

export function useEventDemo() {
  const state = useContext(EventDemoContext);
  if (!state) throw new Error('EventDemoProvider is missing');
  return state;
}
