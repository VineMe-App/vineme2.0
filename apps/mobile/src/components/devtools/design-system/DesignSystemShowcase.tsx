import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from '@/components/ui/Text';
import { ThemeProvider } from '@/theme/provider';
import { useTheme } from '@/theme/provider/useTheme';
import {
  ColourTokens,
  RadiusTokens,
  ShadowTokens,
  SpacingTokens,
  TypeTokens,
} from './TokenSections';
import {
  AvatarSection,
  BadgeSection,
  ButtonSection,
  CardSection,
  ChartSection,
  FeedbackSection,
  InputSection,
  LayoutSection,
  NotShownSection,
  OverlaySection,
  SelectionSection,
} from './ComponentSections';

/**
 * Dev-only design system showcase (#473): every theme token and the shared
 * components in src/components/ui/, in light or dark. Opened from 🐞 → Styles
 * in VineMe (Dev). The toggle wraps the page in its own ThemeProvider, so it
 * doesn't change the rest of the app.
 */
export function DesignSystemShowcase() {
  const [dark, setDark] = useState(false);
  const mode = dark ? 'dark' : 'light';
  return (
    <ThemeProvider key={mode} initialTheme={mode}>
      <ShowcaseBody dark={dark} onToggle={setDark} />
    </ThemeProvider>
  );
}

function ShowcaseBody({
  dark,
  onToggle,
}: {
  dark: boolean;
  onToggle: (dark: boolean) => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.fill,
        { backgroundColor: theme.colors.background.primary },
      ]}
    >
      <View
        style={[
          styles.toolbar,
          {
            padding: theme.spacing[4],
            borderBottomColor: theme.colors.border.primary,
            backgroundColor: theme.colors.surface.primary,
          },
        ]}
      >
        <Text variant="label">Dark mode</Text>
        <Switch
          value={dark}
          onValueChange={onToggle}
          accessibilityLabel="Dark mode"
        />
      </View>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: theme.spacing[4],
          paddingBottom: theme.spacing[16],
        }}
      >
        <Text
          variant="bodySmall"
          color="secondary"
          style={{ marginTop: theme.spacing[4] }}
        >
          Tokens come from the live theme (src/theme/). Compare them with
          DESIGN.md, which is the source of truth.
        </Text>
        <ColourTokens />
        <TypeTokens />
        <SpacingTokens />
        <RadiusTokens />
        <ShadowTokens />
        <ButtonSection />
        <InputSection />
        <SelectionSection />
        <CardSection />
        <BadgeSection />
        <AvatarSection />
        <FeedbackSection />
        <LayoutSection />
        <ChartSection />
        <OverlaySection />
        <NotShownSection />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
