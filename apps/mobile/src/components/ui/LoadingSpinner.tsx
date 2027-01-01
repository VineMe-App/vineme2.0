import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { CircleLoader } from './CircleLoader';

type SpinnerSize = 'small' | 'medium' | 'large';

interface LoadingSpinnerProps {
  size?: SpinnerSize;
  color?: string;
  message?: string;
  overlay?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  animated?: boolean;
}

export function LoadingSpinner({
  size = 'large',
  color,
  message,
  overlay = false,
  testID,
  accessibilityLabel,
  animated = true,
}: LoadingSpinnerProps) {
  return (
    <View
      style={overlay ? [styles.container, styles.overlay] : styles.container}
      testID={testID}
    >
      <CircleLoader
        size={{ small: 20, medium: 32, large: 44 }[size]}
        color={color}
        accessibilityLabel={accessibilityLabel}
        animated={animated}
      />
      {message && (
        <Text variant="body" color="secondary" style={styles.message}>
          {message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18, // lg spacing
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    zIndex: 1000,
  },
  message: {
    marginTop: 12, // md spacing
    textAlign: 'center',
  },
});
