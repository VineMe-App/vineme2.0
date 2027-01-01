import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { LegalLinks } from '../LegalLinks';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (obj: any) => obj.ios || obj.default },
  StyleSheet: {
    create: (styles: any) => styles,
    flatten: (styles: any) => styles,
  },
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  Linking: { openURL: jest.fn() },
}));

jest.mock('../Text', () => ({ Text: 'Text' }));

jest.mock('@/theme/provider/useTheme', () => ({
  useTheme: () => ({ theme: { spacing: { 4: 16, 6: 24, 11: 44 } } }),
}));

describe('LegalLinks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ['Terms & Conditions', 'https://getvineme.app/legal/end-user-terms'],
    ['Privacy Policy', 'https://getvineme.app/legal/privacy-policy'],
  ])('opens the %s page on the website', (label, url) => {
    const { getByLabelText } = render(<LegalLinks />);

    fireEvent.press(getByLabelText(label));

    expect(Linking.openURL).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).toHaveBeenCalledWith(url);
  });
});
