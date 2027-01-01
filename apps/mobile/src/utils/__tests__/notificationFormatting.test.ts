import { describe, expect, it } from '@jest/globals';
import { validateActionUrl } from '../notificationFormatting';

describe('validateActionUrl', () => {
  it('allows legitimate internal notification routes', () => {
    const validUrls = [
      '/user/10000000-0000-4000-8000-000000000001?fromNotification=1',
      '/user/10000000-0000-4000-8000-000000000001',
      '/profile/10000000-0000-4000-8000-000000000001?fromNotification=1',
      '/group/30000000-0000-4000-8000-000000000001',
      '/group/30000000-0000-4000-8000-000000000001/requests',
      '/group-management/30000000-0000-4000-8000-000000000001?tab=requests',
      '/admin/manage-groups?groupId=30000000-0000-4000-8000-000000000001',
      '/admin/manage-users?tab=needs_help&userId=10000000-0000-4000-8000-000000000001',
      '/event/40000000-0000-4000-8000-000000000001',
      '/(tabs)',
      '/(tabs)/groups',
    ];

    for (const url of validUrls) {
      expect(validateActionUrl(url).isValid).toBe(true);
    }
  });

  it('rejects external URLs, schemes, path traversal, and unknown routes', () => {
    const invalidUrls = [
      'https://evil.example/phish',
      'http://evil.example',
      '//evil.example/redirect',
      'javascript:alert(1)',
      'exp://attacker.example/--/steal',
      '/group/../../admin/manage-users',
      '/user/123?redirect=https://evil.example',
      '/unknown-route/123',
    ];

    for (const url of invalidUrls) {
      const result = validateActionUrl(url);
      expect(result.isValid).toBe(false);
      expect(result.error?.code).toBe('INVALID_ACTION_URL');
    }
  });
});
