import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/provider/useTheme';

/** A titled block on the design system showcase. */
export function ShowcaseSection({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.section,
        {
          gap: theme.spacing[3],
          paddingVertical: theme.spacing[5],
          borderBottomColor: theme.colors.border.primary,
        },
      ]}
    >
      <Text variant="h4">{title}</Text>
      {note ? (
        <Text variant="bodySmall" color="secondary">
          {note}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** One labelled example inside a section, e.g. "Disabled". */
export function ShowcaseItem({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: theme.spacing[1.5] }}>
      <Text variant="caption" color="tertiary">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** Lays examples out in a wrapping row. */
export function ShowcaseRow({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.row, { gap: theme.spacing[3] }]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  section: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
