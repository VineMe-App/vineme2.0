import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { DesignSystemShowcase } from '@/components/devtools/design-system/DesignSystemShowcase';
import { devToolsEnabled } from '@/devtools/devToolsEnabled';

/**
 * /dev/design-system: dev-only design system showcase (#473).
 * Only reachable where the 🐞 DevTools are (Metro and VineMe (Dev)); the
 * preview and live apps redirect home.
 */
export default function DesignSystemScreen() {
  if (!devToolsEnabled()) return <Redirect href="/" />;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Design system' }} />
      <DesignSystemShowcase />
    </>
  );
}
