import { View } from 'react-native';
import React from 'react';
import { describe, it, expect, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { EventDemoProvider } from './EventDemo';
import { EventPreview, NextEventShortcut } from './EventPreview';

Object.assign(jest.requireMock<object>('react-native'), {
  Image: 'Image',
  Pressable: 'Pressable',
});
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
