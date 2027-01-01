import React from 'react';
import { Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './Text';
import { useTheme } from '@/theme/provider/useTheme';
import { LEGAL_URLS } from '@/utils/constants';

const LINKS = [
  { label: 'Terms & Conditions', url: LEGAL_URLS.terms },
  { label: 'Privacy Policy', url: LEGAL_URLS.privacyPolicy },
];

/** Links to the Terms and Privacy Policy on the website, side by side. */
export function LegalLinks() {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.container,
        { marginTop: theme.spacing[4], columnGap: theme.spacing[6] },
      ]}
    >
      {LINKS.map(({ label, url }) => (
        <TouchableOpacity
          key={label}
          onPress={() => Linking.openURL(url)}
          style={[styles.link, { minHeight: theme.spacing[11] }]}
          accessibilityRole="link"
          accessibilityLabel={label}
        >
          <Text variant="bodySmall" color="secondary" style={styles.text}>
            {label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  link: {
    justifyContent: 'center',
  },
  text: {
    textDecorationLine: 'underline',
  },
});
