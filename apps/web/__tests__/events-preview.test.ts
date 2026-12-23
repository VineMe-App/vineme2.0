import { expect, it, vi } from 'vitest';
import {
  mobilePreview,
  resolveMobilePreview,
  webPreview,
} from '../../../scripts/events-preview.cjs';

const pair = {
  EVENTS_SUPABASE_URL: 'https://blcdwyxczkirobopldif.supabase.co',
  EVENTS_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + 'fixture',
};
const web = { VERCEL_ENV: 'preview', VERCEL_TARGET_ENV: 'preview' };
const mobile = { APP_VARIANT: 'development', EVENTS_PR: 'true' };

it('points both preview clients at the same isolated project', () => {
  expect(webPreview({ ...web, ...pair })).toEqual({
    NEXT_PUBLIC_SUPABASE_URL: pair.EVENTS_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: pair.EVENTS_SUPABASE_PUBLISHABLE_KEY,
  });
  expect(mobilePreview({ ...mobile, ...pair })).toEqual({
    EXPO_PUBLIC_SUPABASE_URL: pair.EVENTS_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: pair.EVENTS_SUPABASE_PUBLISHABLE_KEY,
    EXPO_PUBLIC_EVENT_BOOKINGS: 'true',
  });
});

it('keeps web defaults and refuses an unconfigured Events QR', async () => {
  expect(webPreview(web)).toEqual({});
  expect(() => mobilePreview(mobile)).toThrow(/isolated/);
  await expect(resolveMobilePreview(mobile)).rejects.toThrow(/EAS/);
});

it('uses explicit development settings without making any management requests', async () => {
  const request = vi.fn();
  expect(await resolveMobilePreview({ ...mobile, ...pair }, request)).toEqual(
    mobilePreview({ ...mobile, ...pair })
  );
  expect(
    await resolveMobilePreview({ ...mobile, EVENTS_PR: 'false' }, request)
  ).toEqual({});
  await expect(
    resolveMobilePreview({ ...mobile, APP_VARIANT: 'production' }, request)
  ).rejects.toThrow(/development/);
  await expect(
    resolveMobilePreview(
      { ...mobile, EVENTS_SUPABASE_URL: pair.EVENTS_SUPABASE_URL },
      request
    )
  ).rejects.toThrow(/isolated/);
  expect(request).not.toHaveBeenCalled();
});

const build = { ...mobile, SUPABASE_ACCESS_TOKEN: 'test-only' };
it('fetches only the pinned publishable key and exports just the three client values', async () => {
  const request = vi.fn(async (url: unknown, options?: RequestInit) => {
    const { origin, pathname } = new URL(String(url));
    expect(origin).toBe('https://api.supabase.com');
    expect(pathname).toMatch(
      /^\/v1\/projects\/blcdwyxczkirobopldif\/api-keys\/[0-9a-f-]{36}$/
    );
    expect(options?.redirect).toBe('error');
    return Response.json({
      id: pathname.split('/').pop(),
      type: 'publishable',
      api_key: pair.EVENTS_SUPABASE_PUBLISHABLE_KEY,
      disabled: false,
    });
  });
  expect(await resolveMobilePreview(build, request)).toEqual(
    mobilePreview({ ...mobile, ...pair })
  );
  expect(request).toHaveBeenCalledTimes(1);
});

it.each([
  { type: 'secret' },
  { disabled: true },
  { id: 'wrong' },
  { api_key: 'invalid' },
])('rejects an invalid key response %j', async (override) => {
  const request = async (url: unknown) =>
    Response.json({
      id: new URL(String(url)).pathname.split('/').pop(),
      type: 'publishable',
      api_key: pair.EVENTS_SUPABASE_PUBLISHABLE_KEY,
      ...override,
    });
  await expect(resolveMobilePreview(build, request)).rejects.toThrow();
});

it('never falls back to demo events on a failed lookup', async () => {
  await expect(
    resolveMobilePreview(build, async () => new Response(null, { status: 403 }))
  ).rejects.toThrow(/EAS/);
});

it('leaves local, staging, release and ordinary mobile previews alone', () => {
  for (const target of ['staging', 'production', 'development', undefined]) {
    expect(webPreview({ ...web, ...pair, VERCEL_TARGET_ENV: target })).toEqual(
      {}
    );
  }
  expect(webPreview({ ...web, ...pair, VERCEL_ENV: 'production' })).toEqual({});
  expect(mobilePreview({ ...mobile, ...pair, EVENTS_PR: 'false' })).toEqual({});
  expect(
    mobilePreview({ ...mobile, ...pair, APP_VARIANT: 'production' })
  ).toEqual({});
});

it.each([
  { EVENTS_SUPABASE_URL: undefined },
  { EVENTS_SUPABASE_PUBLISHABLE_KEY: undefined },
  { EVENTS_SUPABASE_PUBLISHABLE_KEY: 'invalid' },
  { EVENTS_SUPABASE_URL: 'https://iacvrqgbtfnqkfserxmo.supabase.co' },
  { EVENTS_SUPABASE_URL: 'https://knwlfuysipixbwuzvyen.supabase.co' },
  { EVENTS_SUPABASE_URL: 'https://example.org' },
])('blocks incomplete or unsafe preview settings', (invalid) => {
  expect(() => webPreview({ ...web, ...pair, ...invalid })).toThrow(/isolated/);
  expect(() => mobilePreview({ ...mobile, ...pair, ...invalid })).toThrow(
    /isolated/
  );
});
