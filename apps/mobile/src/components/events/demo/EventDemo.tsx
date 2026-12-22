import React, { createContext, useContext, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';

export type DemoEvent = {
  id: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  description: string;
  artwork: ImageSourcePropType;
  codes: ImageSourcePropType[];
};

// Bundled sample codes contain only "VineMe demo only", the event key and
// ticket number. The prototype never issues credentials or calls a service.
export const demoEvents: DemoEvent[] = [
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

type Screen =
  | { page: 'upcoming' }
  | { page: 'details'; event: DemoEvent }
  | { page: 'wallet'; event?: DemoEvent; index: number };

function useDemoState() {
  const [bookings, setBookings] = useState<Record<string, number>>({});
  const [screen, navigate] = useState<Screen>({ page: 'upcoming' });
  const booked = demoEvents.filter((event) => bookings[event.id]);
  function showTickets(event?: DemoEvent, index = 0) {
    navigate({ page: 'wallet', event, index });
  }
  function reserve(event: DemoEvent, quantity: number) {
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > event.codes.length
    )
      return;
    setBookings((current) =>
      current[event.id] ? current : { ...current, [event.id]: quantity }
    );
    showTickets(event);
  }
  function reset() {
    setBookings({});
    navigate({ page: 'upcoming' });
  }
  return { bookings, booked, screen, navigate, showTickets, reserve, reset };
}

const EventDemoContext = createContext<ReturnType<typeof useDemoState> | null>(
  null
);

export function EventDemoProvider({ children }: React.PropsWithChildren) {
  const value = useDemoState();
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
