# Web app & Clergy Dashboard (`apps/web`)

> **Summary.** A Next.js 16 App Router site on Vercel. It serves the public website (church finder, legal pages, contact form) and the Clergy Dashboard at `/dashboard`. Dashboard pages are client components that query Supabase with the browser client as the signed-in admin, so RLS applies.

Last verified against code: 2026-11-22

> ⚠️ Next.js 16 has breaking changes. Read `apps/web/AGENTS.md` and `node_modules/next/dist/docs/` before writing web code.

## Routes (`app/`)

| Route | Purpose |
| --- | --- |
| `/` | Marketing site |
| `/find`, `/church` | Find a church or group (MapLibre maps, `maplibre-worker/`) |
| `/legal/*` | Church terms, end-user terms, privacy policy |
| `/login`, `/reset` | Admin sign-in and password reset |
| `/auth/verify-email` | Email verification deep-link handoff page with interactive fallback (`/verify-email` and `/auth/verify-email.html` redirect here) |
| `/events/[id]` | Published invitation, with optional existing-account sign-in for church members |
| `/dashboard/events` | Create, edit, review, publish and unpublish free listings for the administrator’s home church |
| `/dashboard` | Overview, `follow-ups`, `groups`, `members`, `reports` (Insights), `settings`, `profile` |
| `/api/contact` | Server route that sends contact-form email through SendGrid |
| `/.well-known/*` | Universal / App Link host files (`public/.well-known/apple-app-site-association`; `/.well-known/assetlinks.json` rewritten to `/api/well-known/assetlinks`) |

## Event links (Events branch)

The dashboard uses UK time and saves an absolute start time. It rejects times that repeat or disappear at clock changes. The invitation shell has generic metadata. The browser requests the invitation by UUID over POST, repeats the check on session changes and page return, and never stores the response in the dashboard query cache. There is no booking or payment flow. A member can use their existing account without gaining dashboard access.

## Dashboard data flow

```mermaid
flowchart LR
  P["Dashboard page<br/>app/dashboard/**"] --> Q["useDashboardQuery(fetcher)<br/>lib/dashboard/use-dashboard-query.ts"]
  Q --> CTX["AdminContext<br/>church, role, supabase client"]
  Q --> F["Query functions<br/>lib/dashboard/queries.ts"]
  F --> SB["Browser Supabase client<br/>lib/supabase/client.ts"]
  SB --> V[("Tables / security_invoker views<br/>RLS as the admin")]
  P --> UI["components/dashboard/*<br/>Sheets · charts · map"]
  P --> T["Labels<br/>lib/dashboard/terms.ts"]
```

### Returning to dashboard pages

The dashboard layout owns a TanStack Query client and in-memory view preferences. Changing the admin, church or service remounts that boundary. Signing out discards the session. Query keys also include all three identifiers. No dashboard results or search terms go into browser storage. Private contact lookups stay in the open page.

Fresh results are reused for 30 seconds on Overview and Follow-ups, two minutes on Members and Groups, and five minutes on Insights and Profile. Stale results refresh in the background on return or tab focus. Inactive queries expire after ten minutes. A successful bio edit updates the profile cache. A 120 ms navigation hover or focus starts a read unless the browser requests reduced data use.

The dashboard remembers filters, views and scroll positions during the session. A first load waits 250 ms before showing Circle. Once shown, it stays for at least 400 ms. Fast reads and cached visits skip the animation.

Rules (from `apps/web/AGENTS.md`):

- Use the words in [apps/web/docs/dashboard/glossary.md](../../apps/web/docs/dashboard/glossary.md) exactly. UI labels come from `lib/dashboard/terms.ts`.
- Numbers come from the request and person views, never from new calculations in components.
- Reuse the shared contact block, avatar and drawers (`*Sheet.tsx`).
- Design system: [apps/web/app/dashboard/DESIGN.md](../../apps/web/app/dashboard/DESIGN.md).

## Deployment

Vercel project with root directory `apps/web` and ignored build step `git diff HEAD^ HEAD --quiet -- . ../../packages/shared`. Env vars: see [guides/environment-setup.md](../guides/environment-setup.md#web-app). The contact form (`/api/contact`) uses server-only secrets. Sentry is configured in `sentry.*.config.ts` and `instrumentation*.ts`.
