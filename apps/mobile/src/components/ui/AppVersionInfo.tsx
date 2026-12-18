import React from 'react';
import { StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Text } from './Text';
import { useTheme } from '@/theme/provider/useTheme';

/**
 * Shows which code the app is running: version, update channel and the
 * current over-the-air update (or "built-in" for the code in the build).
 * Helps testers and support tell builds and OTA updates apart.
 */
export function getAppVersionLabel(): string {
  const version = Constants.expoConfig?.version ?? 'unknown';
  const parts = [`Version ${version}`];

  if (Updates.isEnabled) {
    if (Updates.channel) parts.push(Updates.channel);
    parts.push(
      Updates.isEmbeddedLaunch || !Updates.updateId
        ? 'built-in'
        : `update ${Updates.updateId.slice(0, 8)}`
    );
  }

  return parts.join(' · ');
}

export function AppVersionInfo() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { marginTop: theme.spacing[4] }]}>
      <Text
        variant="caption"
        color="tertiary"
        style={styles.text}
        accessibilityLabel="App version"
        selectable
      >
        {getAppVersionLabel()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  text: {
    textAlign: 'center',
  },
});
