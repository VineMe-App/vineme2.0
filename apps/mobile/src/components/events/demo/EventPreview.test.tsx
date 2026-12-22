import { View } from 'react-native';
import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConnectedEvents } from '../ConnectedEvents';
import { act, fireEvent, render } from '@testing-library/react-native';
import { EventDemoProvider } from './EventDemo';
import { EventPreview, NextEventShortcut } from './EventPreview';

Object.assign(jest.requireMock<object>('react-native'), {
  Image: 'Image',
  Pressable: 'Pressable',
});
jest.mock('@/services/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('react-native-svg', () => ({ SvgXml: 'SvgXml' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('@react-navigation/bottom-tabs', () => ({
  useBottomTabBarHeight: () => 80,
}));
jest.mock('@/theme/provider/useTheme', () => ({
  useTheme: () => {
    const { lightTheme } = jest.requireActual<
      typeof import('@/theme/themes/light')
    >('@/theme/themes/light');
    return { ...lightTheme, theme: lightTheme };
  },
}));
jest.mock('@/components/ui/Button', () => ({
  Button: ({ title, onPress }: { title: string; onPress: () => void }) =>
    jest
      .requireActual<typeof import('react')>('react')
      .createElement('Text', { onPress }, title),
}));

const tree = (user: string) => (
  <View>
    <EventDemoProvider key={user}>
      <EventPreview />
      <NextEventShortcut />
    </EventDemoProvider>
  </View>
);

describe('Events demo', () => {
  it('reserves two places, switches codes and clears the wallet on account change', () => {
    const ui = render(tree('first'));
    fireEvent.press(ui.getByText('Songs at Sunset'));
    fireEvent.press(ui.getByLabelText('Add one ticket'));
    fireEvent.press(ui.getByText('Reserve 2 tickets'));
    expect(ui.getByText('Ticket 1 of 2')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Next ticket'));
    expect(
      ui.getByLabelText('Demo QR code 2 for Songs at Sunset')
    ).toBeTruthy();
    expect(ui.getByText('Your next event · Demo')).toBeTruthy();
    fireEvent.press(ui.getByText('Upcoming'));
    expect(ui.getByText('2 tickets booked')).toBeTruthy();
    ui.rerender(tree('second'));
    fireEvent.press(ui.getByText('My tickets'));
    expect(ui.getByText('No tickets yet')).toBeTruthy();
    expect(ui.queryByText('Your next event · Demo')).toBeNull();
  });
  it('keeps sold-out events read-only and limits reservations to available codes', () => {
    const ui = render(tree('first'));
    fireEvent.press(ui.getByText('Sunday lunch'));
    expect(ui.getByText('Sold out')).toBeTruthy();
    expect(ui.queryByText(/Reserve [0-9]/)).toBeNull();
    fireEvent.press(ui.getByText('Back to events'));
    fireEvent.press(ui.getByText('A day of prayer'));
    for (let n = 0; n < 5; n++)
      fireEvent.press(ui.getByLabelText('Add one ticket'));
    fireEvent.press(ui.getByText('Reserve 4 tickets'));
    expect(ui.getByText('Ticket 1 of 4')).toBeTruthy();
    fireEvent.press(ui.getByText('Reset demo bookings'));
    expect(ui.queryByText(/tickets booked/)).toBeNull();
  });
});

describe('Connected church events', () => {
  const entry = {
    id: 'calendar-entry',
    title: 'Community lunch',
    venue: 'Hall',
    date: 'Wednesday',
    time: '18:00',
    host: 'Test host',
    artwork: 1,
    description: 'Church only',
    codes: [] as string[],
    remaining: 2,
  };
  const book = jest.fn(async () => ['first-code', 'second-code']);
  const source = {
    loading: false,
    unavailable: false,
    refreshing: false,
    saving: false,
    refresh: jest.fn(),
    book,
    events: [entry],
  };
  function connected(overrides: Partial<typeof source> = {}) {
    return (
      <EventDemoProvider source={{ ...source, ...overrides }}>
        <EventPreview />
        <NextEventShortcut />
      </EventDemoProvider>
    );
  }

  it('uses server inventory, shows sold-out bookings, and discards withdrawn tickets', async () => {
    const ui = render(connected());
    expect(ui.queryByText('Songs at Sunset')).toBeNull();
    fireEvent.press(ui.getByText(entry.title));
    expect(ui.getByText('Hosted by Test host')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Add one ticket'));
    await act(async () => {
      await fireEvent.press(ui.getByText('Reserve 2 tickets'));
    });
    expect(book).toHaveBeenCalledWith(entry.id, 2);
    ui.rerender(
      connected({
        events: [
          { ...entry, codes: ['first-code', 'second-code'], remaining: 0 },
        ],
      })
    );
    expect(await ui.findByText('Ticket 1 of 2')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Next ticket'));
    expect(
      ui.getByLabelText('Ticket QR code 2 for Community lunch')
    ).toBeTruthy();
    expect(ui.queryByText('Reset demo bookings')).toBeNull();
    ui.rerender(connected({ events: [] }));
    expect(ui.queryByText(entry.venue)).toBeNull();
    expect(ui.queryByText('Your next event')).toBeNull();
  });

  it('never substitutes sample listings for an unavailable backend', () => {
    const ui = render(connected({ unavailable: true }));
    expect(ui.getByText(/couldn’t load events/)).toBeTruthy();
    expect(ui.queryByText('Songs at Sunset')).toBeNull();
    expect(ui.queryByText(entry.title)).toBeNull();
  });
});

it('books against the active account and reloads the wallet after a new session', async () => {
  let reserved = false;
  const { supabase } = jest.requireMock<{ supabase: { rpc: jest.Mock } }>(
    '@/services/supabase'
  );
  supabase.rpc.mockImplementation(async (name, params) => {
    if (name === 'reserve_free_church_event') {
      reserved = true;
      return { data: ['code-a'], error: null };
    }
    const buyer = (params as { p_account_id: string }).p_account_id === 'buyer';
    return {
      data: [
        {
          listing_id: 'church-event',
          title: 'Community meal',
          host_name: 'Test church',
          audience: 'church',
          venue: 'Garden',
          starts_at: '2099-06-15T18:00:00Z',
          remaining: reserved ? 0 : 1,
          ticket_codes: buyer && reserved ? ['code-a'] : [],
        },
      ],
      error: null,
    };
  });
  const makeTree = (id: string) => (
    <QueryClientProvider client={new QueryClient()}>
      <ConnectedEvents key={id} accountId={id}>
        <EventPreview />
      </ConnectedEvents>
    </QueryClientProvider>
  );
  const ui = render(makeTree('buyer'));
  fireEvent.press(await ui.findByText('Community meal'));
  expect(ui.getByText(/19:00 \(UK\)/)).toBeTruthy();
  await act(async () => {
    await fireEvent.press(ui.getByText('Reserve 1 ticket'));
  });
  expect(await ui.findByText('Ticket 1 of 1')).toBeTruthy();
  expect(supabase.rpc).toHaveBeenCalledWith('reserve_free_church_event', {
    p_account_id: 'buyer',
    p_listing_id: 'church-event',
    p_quantity: 1,
  });
  ui.rerender(makeTree('other'));
  expect(await ui.findByText('Sold out')).toBeTruthy();
  expect(ui.queryByText('Ticket 1 of 1')).toBeNull();
  ui.rerender(makeTree('buyer'));
  fireEvent.press(await ui.findByText('My tickets'));
  expect(
    await ui.findByLabelText('Ticket QR code 1 for Community meal')
  ).toBeTruthy();
});
