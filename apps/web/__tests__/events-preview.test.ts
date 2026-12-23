import { expect, it } from "vitest";
import { mobilePreview, webPreview } from "../../../scripts/events-preview.cjs";

const pair = {
  EVENTS_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  EVENTS_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_" + "fixture",
};
const web = { VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "preview" };
const mobile = { APP_VARIANT: "development", EVENTS_PR: "true" };

it("points both preview clients at the same isolated project", () => {
  expect(webPreview({ ...web, ...pair })).toEqual({
    NEXT_PUBLIC_SUPABASE_URL: pair.EVENTS_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: pair.EVENTS_SUPABASE_PUBLISHABLE_KEY,
  });
  expect(mobilePreview({ ...mobile, ...pair })).toEqual({
    EXPO_PUBLIC_SUPABASE_URL: pair.EVENTS_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: pair.EVENTS_SUPABASE_PUBLISHABLE_KEY,
    EXPO_PUBLIC_EVENT_BOOKINGS: "true",
  });
});

it("keeps the existing defaults until provisioned", () => {
  expect(webPreview(web)).toEqual({});
  expect(mobilePreview(mobile)).toEqual({
    EXPO_PUBLIC_EVENT_BOOKINGS: "false",
  });
});

it("leaves local, staging, release and ordinary mobile previews alone", () => {
  for (const target of ["staging", "production", "development", undefined]) {
    expect(webPreview({ ...web, ...pair, VERCEL_TARGET_ENV: target })).toEqual(
      {},
    );
  }
  expect(webPreview({ ...web, ...pair, VERCEL_ENV: "production" })).toEqual({});
  expect(mobilePreview({ ...mobile, ...pair, EVENTS_PR: "false" })).toEqual({});
  expect(
    mobilePreview({ ...mobile, ...pair, APP_VARIANT: "production" }),
  ).toEqual({});
});

it.each([
  { EVENTS_SUPABASE_URL: undefined },
  { EVENTS_SUPABASE_PUBLISHABLE_KEY: undefined },
  { EVENTS_SUPABASE_PUBLISHABLE_KEY: "invalid" },
  { EVENTS_SUPABASE_URL: "https://iacvrqgbtfnqkfserxmo.supabase.co" },
  { EVENTS_SUPABASE_URL: "https://knwlfuysipixbwuzvyen.supabase.co" },
  { EVENTS_SUPABASE_URL: "https://example.org" },
])("blocks incomplete or unsafe preview settings", (invalid) => {
  expect(() => webPreview({ ...web, ...pair, ...invalid })).toThrow(/isolated/);
  expect(() => mobilePreview({ ...mobile, ...pair, ...invalid })).toThrow(
    /isolated/,
  );
});
