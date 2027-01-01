import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/provider/useTheme';
import { typographyVariants } from '@/theme/tokens/typography';
import { ShowcaseSection } from './ShowcaseSection';
import { colourGroups } from './colourGroups';

// Everything here is read from the live theme, so new or changed tokens show
// up without editing this file.

function Swatch({ name, value }: { name: string; value: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ width: theme.spacing[20], gap: theme.spacing[0.5] }}>
      <View
        style={{
          height: theme.spacing[12],
          borderRadius: theme.borderRadius.md,
          backgroundColor: value,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.colors.border.primary,
        }}
      />
      <Text variant="caption">{name}</Text>
      <Text variant="caption" color="tertiary" selectable>
        {value}
      </Text>
    </View>
  );
}

export function ColourTokens() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection
      title="Colours"
      note="theme.colors, grouped as in src/theme/tokens/colors.ts."
    >
      {colourGroups(theme.colors).map((group) => (
        <View key={group.name} style={{ gap: theme.spacing[2] }}>
          <Text variant="label">{group.name}</Text>
          <View style={[styles.wrap, { gap: theme.spacing[2] }]}>
            {group.swatches.map(([name, value]) => (
              <Swatch key={name} name={name} value={value} />
            ))}
          </View>
        </View>
      ))}
    </ShowcaseSection>
  );
}

export function TypeTokens() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection
      title="Type"
      note="Text variants (typographyVariants), then the raw font size scale."
    >
      {Object.entries(typographyVariants).map(([variant, config]) => (
        <View key={variant}>
          <Text variant={variant}>The quick brown fox</Text>
          <Text variant="caption" color="tertiary">
            {variant} · {config.fontSize}/{config.lineHeight} ·{' '}
            {config.fontWeight}
          </Text>
        </View>
      ))}
      <Text variant="label">Font size scale</Text>
      {Object.entries(theme.typography.fontSize).map(([name, size]) => (
        <Text key={name} style={{ fontSize: size }}>
          {name} · {size}
        </Text>
      ))}
      <Text variant="label">Font families</Text>
      {Object.entries(theme.typography.fontFamily).map(([name, family]) => (
        <Text key={name} style={{ fontFamily: family }}>
          {name} · {family}
        </Text>
      ))}
    </ShowcaseSection>
  );
}

export function SpacingTokens() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection title="Spacing" note="theme.spacing">
      {Object.entries(theme.spacing)
        .sort((a, b) => a[1] - b[1])
        .map(([name, size]) => (
          <View
            key={name}
            style={[styles.spacingRow, { gap: theme.spacing[3] }]}
          >
            <Text
              variant="caption"
              color="secondary"
              style={{ width: theme.spacing[16] }}
            >
              {name} · {size}
            </Text>
            <View
              style={{
                width: size,
                height: theme.spacing[3],
                backgroundColor: theme.colors.primary[500],
              }}
            />
          </View>
        ))}
    </ShowcaseSection>
  );
}

export function RadiusTokens() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection title="Radii" note="theme.borderRadius">
      <View style={[styles.wrap, { gap: theme.spacing[3] }]}>
        {Object.entries(theme.borderRadius).map(([name, radius]) => (
          <View key={name} style={{ gap: theme.spacing[1] }}>
            <View
              style={{
                width: theme.spacing[16],
                height: theme.spacing[16],
                borderRadius: radius,
                backgroundColor: theme.colors.surface.secondary,
                borderWidth: 1,
                borderColor: theme.colors.border.secondary,
              }}
            />
            <Text variant="caption" color="secondary">
              {name} · {radius}
            </Text>
          </View>
        ))}
      </View>
    </ShowcaseSection>
  );
}

export function ShadowTokens() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection title="Shadows" note="theme.shadows">
      <View style={[styles.wrap, { gap: theme.spacing[5] }]}>
        {Object.entries(theme.shadows).map(([name, shadow]) => (
          <View key={name} style={{ gap: theme.spacing[1] }}>
            <View
              style={[
                shadow,
                {
                  width: theme.spacing[16],
                  height: theme.spacing[16],
                  borderRadius: theme.borderRadius.lg,
                  backgroundColor: theme.colors.surface.primary,
                },
              ]}
            />
            <Text variant="caption" color="secondary">
              {name}
            </Text>
          </View>
        ))}
      </View>
    </ShowcaseSection>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  spacingRow: { flexDirection: 'row', alignItems: 'center' },
});
