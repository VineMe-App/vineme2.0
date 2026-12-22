import React from 'react';
import { Redirect } from 'expo-router';
import { eventDemoEnabled } from '@/components/events/demo/enabled';
import { EventPreview } from '@/components/events/demo/EventPreview';

export default function EventsScreen() {
  return eventDemoEnabled ? <EventPreview /> : <Redirect href="/(tabs)" />;
}
