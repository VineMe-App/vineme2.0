import { describe, expect, it } from '@jest/globals';
import { isProductionSupabaseUrl } from '../supabaseEnvironment';

describe('isProductionSupabaseUrl', () => {
  it('detects the production project', () => {
    expect(
      isProductionSupabaseUrl('https://knwlfuysipixbwuzvyen.supabase.co')
    ).toBe(true);
  });

  it('allows local and other projects', () => {
    expect(isProductionSupabaseUrl('http://127.0.0.1:54321')).toBe(false);
    expect(isProductionSupabaseUrl('http://192.168.1.20:54321')).toBe(false);
    expect(
      isProductionSupabaseUrl('https://abcdefghijklmnopqrst.supabase.co')
    ).toBe(false);
  });

  it('handles missing or invalid URLs', () => {
    expect(isProductionSupabaseUrl(undefined)).toBe(false);
    expect(isProductionSupabaseUrl('not a url')).toBe(false);
  });
});
