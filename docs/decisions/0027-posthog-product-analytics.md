# ADR-0027: PostHog for product analytics, consent first and no personal data

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** _TODO: confirm (Jacob Hughes-Hallett chose PostHog)_
- **Scope:** cross-cutting (mobile app, website and Clergy Dashboard)
- **Related:** [#547](https://github.com/VineMe-App/vineme2.0/issues/547), [#159](https://github.com/VineMe-App/vineme2.0/issues/159), [#440](https://github.com/VineMe-App/vineme2.0/issues/440)

## Context

We want to know how VineMe is used: monthly and weekly active users, by role, how long sessions last and which screens people open. Sentry already handles errors but isn't built for product analytics. Using a church app can hint at someone's religious belief, which is special category data under UK GDPR, so even usage data needs care.

## Decision

We will use **PostHog on its EU cloud** (`eu.i.posthog.com`) for product analytics in the mobile app (`posthog-react-native`) and the website and Clergy Dashboard (`posthog-js`). Sentry stays for errors.

Rules, enforced in code:

1. **Consent first.** The SDK isn't started, and stores nothing, until the person says yes. Mobile asks once after onboarding (`AnalyticsProvider`) and has a switch under Profile → Communication & Security. The web shows a banner with equally easy "No thanks" and "Allow analytics" buttons, and "Analytics settings" in the footer and the dashboard profile reopens it.
2. **No personal data.** People are identified by their Supabase user ID and a `role` property only (`superadmin`, `church_admin`, `group_leader`, `member`). Never names, phone numbers, emails, free text, church, service or group names or IDs, or safeguarding fields.
3. **Explicit events, plus taps and heatmaps without content.** Web autocapture, session replay, surveys and PostHog error tracking are off. Mobile tap autocapture is on, keeping only the component name and its `testID` or `ph-label`: on-screen text is never captured and UUIDs are replaced with `:id` before sending. Web heatmaps (click and scroll positions, no page content) are on for public pages and dropped for `/dashboard` pages before sending. Mobile screen names come from Expo Router route patterns (`group/[id]`), so IDs never get through. Web URLs lose their query string and fragment, and referrers are cut to their origin (`apps/web/lib/analytics/sanitize.ts`). Custom mobile events must be declared with their allowed properties in `ANALYTICS_EVENTS` (`apps/mobile/src/utils/analytics.ts`).
4. **IP addresses are discarded** (PostHog project setting "Discard client IP data").
5. **Off without a key.** If `EXPO_PUBLIC_POSTHOG_KEY` / `NEXT_PUBLIC_POSTHOG_KEY` isn't set, analytics is off and no prompt appears. Only production sets the key for now, so dev and preview data never mixes with live data.
6. On mobile, signing out forgets the choice and stops tracking, so the next person on that device is asked for themselves.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| PostHog EU cloud (chosen) | EU hosting; product analytics, website heatmaps, feature flags and a data warehouse (EAS build data) in one place; generous free tier | Another supplier to record and delete data from |
| Mixpanel | Mature event analytics | US-first; no feature flags; another supplier anyway |
| Sentry | Already a supplier | Not built for product analytics |
| Vercel Analytics only | Already on the website, cookieless | Web only, page counts only |

## Consequences

- **Good:** usage numbers by role without collecting who people are. Feature flags are available later from the same SDK.
- **Bad / trade-offs:** we only see people who say yes, so numbers are a sample. Church-level breakdowns aren't possible until we decide whether a church ID may be sent (it's special category data by association).
- **Follow-ups:** delete a person's PostHog data when they delete their account (needs a server-side PostHog personal API key, so an Edge Function); decide on a separate PostHog project for dev and preview builds; agree the first list of custom events.
