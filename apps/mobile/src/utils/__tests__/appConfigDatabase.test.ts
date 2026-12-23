import { afterEach, describe, expect, it } from '@jest/globals';
import type { ConfigContext } from 'expo/config';
import appConfig from '../../../app.config';

// The resolved config feeds the Expo fingerprint. If the database settings
// leak into it, a preview on another database gets a runtime version that no
// installed build has, and the QR code can't open it.
describe('app.config database settings', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  function configFor(url: string, key: string) {
    process.env.EXPO_PUBLIC_SUPABASE_URL = url;
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = key;
    return JSON.stringify(appConfig({ config: {} } as ConfigContext));
  }

  it('does not change with the Supabase project', () => {
    expect(configFor('https://one.supabase.co', 'first')).toBe(
      configFor('https://two.supabase.co', 'second')
    );
  });
});
