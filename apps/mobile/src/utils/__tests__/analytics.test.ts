import { describe, expect, it } from '@jest/globals';
import {
  deriveAnalyticsRole,
  pickAllowedProperties,
  screenNameFromSegments,
} from '../analytics';

describe('deriveAnalyticsRole', () => {
  it('prefers the highest role', () => {
    expect(
      deriveAnalyticsRole(['user', 'superadmin', 'church_admin'], true)
    ).toBe('superadmin');
    expect(deriveAnalyticsRole(['user', 'church_admin'], true)).toBe(
      'church_admin'
    );
  });

  it('uses group leadership when there is no admin role', () => {
    expect(deriveAnalyticsRole(['user'], true)).toBe('group_leader');
  });

  it('falls back to member', () => {
    expect(deriveAnalyticsRole(['user'], false)).toBe('member');
    expect(deriveAnalyticsRole(undefined, false)).toBe('member');
  });
});

describe('screenNameFromSegments', () => {
  it('drops route groups and keeps route patterns', () => {
    expect(screenNameFromSegments(['(tabs)', 'groups'])).toBe('groups');
    expect(screenNameFromSegments(['group', '[id]'])).toBe('group/[id]');
  });

  it('names the root screen', () => {
    expect(screenNameFromSegments([])).toBe('home');
    expect(screenNameFromSegments(['(tabs)'])).toBe('home');
  });
});

describe('pickAllowedProperties', () => {
  it('drops anything not on the allow-list', () => {
    expect(
      pickAllowedProperties(['source'], {
        source: 'home',
        name: 'Someone',
        phone: '07123456789',
      })
    ).toEqual({ source: 'home' });
  });

  it('handles no properties', () => {
    expect(pickAllowedProperties(['source'])).toEqual({});
  });
});
