# Deployment and releases

> **Summary.** How code, database migrations, and Edge Functions move safely from local development through Preview QA to Production across Next.js (Vercel), Expo (EAS), and Supabase.

---

## 1. Environments at a glance

Even though both apps share one `dev` branch, **code integration is decoupled from user releases**. The flow below summarises where each app and database environment builds and ships:

```mermaid
flowchart LR
  L["Local dev<br/>(supabase start + seed.sql)"] -->|"PR & merge to dev<br/>(Squash)"| P["Preview / QA<br/>(Vercel Preview · EAS preview · Supabase dev project)"]
  P -->|"Release PR dev → main<br/>(Merge commit)"| PW["Web Production<br/>(Vercel prod auto-deploy)"]
  P -->|"Explicit release tag<br/>(mobile-vX.Y.Z)"| PM["Mobile Stores<br/>(EAS build + submit)"]
```

| Layer | Local | Preview / Dev (`dev` & PRs) | Production (`main` / Store Releases) |
| :--- | :--- | :--- | :--- |
| **Web (`apps/web`)** | `npm run dev:web` (`apps/web/.env.local`) | Vercel Preview deployments (auto on PRs and `dev`) | Vercel Production deployment (auto when `dev` merges into `main`) |
| **Mobile (`apps/mobile`)** | `npm run dev:mobile` / EAS `development` profile (`com.pilotlight.vineme.dev`) | EAS `preview` profile (internal APK / IPA) | EAS `production` profile (`autoIncrement`) submitted via `eas submit`, run by hand |
| **Database & Edge Functions (`supabase/`)** | Local Supabase CLI (`supabase start`, `npm run db:reset`, `supabase/seed.sql`) | Dev Supabase project `iacvrqgbtfnqkfserxmo` (free org "VineMe Dev", dummy data only; [ADR-0011](../decisions/0011-separate-dev-supabase-project.md)) | Supabase Production project (Pro plan; migrations and functions applied by hand on release, see §5) |

Env var locations per environment: [environment-setup.md](./environment-setup.md).

---

## 2. Keeping Preview & QA safe

> [!WARNING]
> **Never leave Vercel Preview (`dev`) pointing at the Production Supabase database.** Testing an in-progress PR or QA'ing `Ready for QA` issues against Production exposes real church member personal data and prevents testing SQL migrations safely before release.

**Current setup (separate dev project, [ADR-0011](../decisions/0011-separate-dev-supabase-project.md)):**

- Previews use the **VineMe Dev Database** project (`iacvrqgbtfnqkfserxmo`), which holds only [dummy data](./dummy-data.md). It is in its own free Supabase organisation, so access to it gives no access to production.
- **Expo:** the `preview` and `development` EAS environments set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to the dev project. Production values are scoped to the `production` environment only. `eas.json` sets no `environment`, so EAS picks it from the profile ([Expo docs](https://docs.expo.dev/eas/environment-variables/usage/)).
- **Vercel:** Preview environment variables point at the dev project. Production Supabase credentials stay under Production only.
- The Supabase GitHub branching integration on production is connected. Opening a PR creates a preview branch on the production organisation (billed per branch hour), built from the repo's migrations and `seed.sql`. Its persistent `main` branch shows "migrations failed", because production's migration history doesn't match the repo, so repair that history before relying on branches to predict a production release. On 7 Dec 2026 the preview branches for PRs #456-#458 ran all migrations, `seed.sql` and the Edge Functions successfully, with a "service health check failed" warning.
- _TODO: add a GitHub Action that pushes migrations and functions to the dev project on merge to `dev`. Until then it is updated by hand._

---

## 3. Deploying Web (`apps/web`)

1. **Pull Requests & `dev`:** Every PR and merge to `dev` builds a **Vercel Preview URL**. Authors of Standard (`risk:standard`) PRs verify UI changes on the Preview URL before merging manually to `dev`.
2. **Release to Production (`dev` → `main`):**
   - Open a release PR from `dev` into `main` (always use **Create a merge commit** so `dev` and `main` never diverge).
   - Ensure `test (20.x)`, `supabase-gate`, `codeowner-gate` (enforcing Code Owner approval on `CODEOWNERS` paths when not authored by `@hugheshallettj` or `@tomoakley`), and **1 approving review** pass.
   - Vercel automatically builds and promotes `apps/web` to production on merge, using its Ignored Build Step (`git diff HEAD^ HEAD --quiet -- . ../../packages/shared`) so mobile-only commits skip unnecessary web builds.
3. **Post-release:** Confirm no new spikes appear in `#sentry-alerts` (`vineme-web`), then move verified `Ready for QA` issues on `VineMe 3.0` to `Done`.

---

## 4. Deploying Mobile (`apps/mobile`)

Merging into `main` does **not** trigger App Store, Play Store, or OTA builds. Nothing in the repo builds the app: someone runs `eas build --profile production` and `eas submit` by hand, then promotes the build from TestFlight / Play internal testing to the stores. The app doesn't use `expo-updates`, so there are no over-the-air updates. See [ADR-0018](../decisions/0018-merging-is-not-releasing.md).

- **EAS profiles (`apps/mobile/eas.json`, project `@tonaeko/vineme-mobile-app`):**
  - `development` — Dev client APK / device build with `APP_VARIANT=development` (`com.pilotlight.vineme.dev`, coexists alongside the live store app on the same phone).
  - `preview` — Internal distribution APK / ad-hoc iOS build for team QA before release.
  - `production` — Store distribution (`distribution: "store"`, `autoIncrement: true`), submitted via `eas submit`. `submit.production` in `eas.json` is empty, so submit credentials come from EAS or are entered interactively. Running `eas submit` creates an EAS workflow run named `submit-ios.yaml` (trigger `EAS_SUBMIT`) on the Expo dashboard. EAS generates it; it isn't a file in the repo, and there is no `.eas/workflows/` folder. The last two runs, both successful, were on 29 May 2026 (checked 2026-12-07).
- **Feature gating:** Wrap incomplete mobile screens or API calls in **`supaflag`** (`useFeatureFlag` — `hooks/useFeatureFlag.ts`) so `dev` and `main` remain shippable at any time.
- **Release tagging & hotfix rule:**
  - Tag each shipped store build cleanly (for example `git tag mobile-v2.0.4 && git push origin mobile-v2.0.4`). No `mobile-v*` tags exist yet (checked 2026-12-07), so start with the next store release.
  - If an urgent store-review patch is needed while `dev` has moved ahead, branch short-lived `release/mobile-x.y.z` from that tag, submit the build, and cherry-pick/merge the fix into `dev`.

---

## 5. Deploying Database Migrations & Edge Functions (`supabase/`)

1. **Author & lint locally:**
   - Generate migrations via `npm run db:migration:new <descriptive_snake_case_name>`, verify from scratch with `npm run db:reset`, and regenerate types with `npm run db:types`.
   - Follow **Expand → Migrate → Contract** ([CONTRIBUTING.md](../../CONTRIBUTING.md#independent-web--mobile-releases-why-one-shared-dev-branch)) so older live mobile builds keep working across app-store rollout windows: add new tables, views (`WITH (security_invoker = true)`), or nullable/defaulted columns first; only drop or rename live objects once older mobile builds are retired.
   - Run `node scripts/check-migration-compat.mjs <migration-file>` locally; CI (`supabase-gate`) runs this automatically before `supabase start`. Intentional Contract-phase cleanups require `-- allow-breaking-migration: <reason>` (at least 10 characters).
2. **Apply to `dev` & `main`:**
   - Migrations and Edge Functions are not applied automatically yet: the dev project is updated by hand after merges to `dev`, and production on release. _TODO: confirm who applies production migrations and how (production's migration history doesn't match the repo, so `supabase db push` can't be used as is)._
   - Detailed SQL & Edge Function checklists: [database-migrations.md](./database-migrations.md) and [edge-functions.md](./edge-functions.md).
