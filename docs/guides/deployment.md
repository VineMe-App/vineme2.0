# Deployment and releases

> **Summary.** How code, database migrations, and Edge Functions move safely from local development through Preview QA to Production across Next.js (Vercel), Expo (EAS), and Supabase.

---

## 1. Environments at a glance

Even though both apps share one `dev` branch, **code integration is decoupled from user releases**. The flow below summarises where each app and database environment builds and ships:

```mermaid
flowchart LR
  L["Local dev<br/>(supabase start + seed.sql)"] -->|"PR & merge to dev<br/>(Squash)"| P["Preview / QA<br/>(Vercel Preview · EAS preview · Supabase dev project)"]
  P -->|"Release PR dev → main<br/>(Merge commit)"| PW["Web Production<br/>(Vercel prod auto-deploy)"]
  P -->|"Release PR dev → main<br/>(EAS release workflow)"| PM["Mobile production<br/>(OTA update, or build + approved submit)"]
```

| Layer | Local | Preview / Dev (`dev` & PRs) | Production (`main` / Store Releases) |
| :--- | :--- | :--- | :--- |
| **Web (`apps/web`)** | `npm run dev:web` (`apps/web/.env.local`) | Vercel Preview deployments (auto on PRs and `dev`) | Vercel Production deployment (auto when `dev` merges into `main`) |
| **Mobile (`apps/mobile`)** | `npm run dev:mobile` / EAS `development` profile (`com.pilotlight.vineme.dev`) | PR updates opened in the dev build; `preview` channel and internal builds on merge to `dev` | `production` channel OTA update, or a store build submitted after approval (`release.yml`) |
| **Database & Edge Functions (`supabase/`)** | Local Supabase CLI (`supabase start`, `npm run db:reset`, `supabase/seed.sql`) | Dev Supabase project `iacvrqgbtfnqkfserxmo` (free org "VineMe Dev", dummy data only; [ADR-0011](../decisions/0011-separate-dev-supabase-project.md)) | Supabase Production project (Pro plan; migrations and functions applied by hand on release, see §5) |

Env var locations per environment: [environment-setup.md](./environment-setup.md).

---

## 2. Keeping Preview & QA safe

> [!WARNING]
> **Never leave Vercel Preview (`dev`) pointing at the Production Supabase database.** Testing an in-progress PR or QA'ing `Ready for QA` issues against Production exposes real church member personal data and prevents testing SQL migrations safely before release.

**Current setup (separate dev project, [ADR-0011](../decisions/0011-separate-dev-supabase-project.md)):**

- Previews use the **VineMe Dev Database** project (`iacvrqgbtfnqkfserxmo`), which holds only [dummy data](./dummy-data.md). It is in its own free Supabase organisation, so access to it gives no access to production.
- **Expo:** the `preview` and `development` EAS environments set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to the dev project. Production values are scoped to the `production` environment only. Each profile in `eas.json` names its `environment` explicitly. The `development` environment was checked on 7 Dec 2026 from a build log. _TODO: confirm `preview`._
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

Mobile releases run on **EAS Workflows** in `apps/mobile/.eas/workflows/` ([ADR-0023](../decisions/0023-ota-updates-and-eas-workflows.md)). The app uses `expo-updates`, so JavaScript and image changes reach installed apps over the air (OTA): the app downloads the update in the background and uses it on the next launch. Changes to native code (a new native library, a permission, an SDK upgrade, most `app.config.ts` changes) still need a new store build. EAS tells the two apart with a **fingerprint** of the native project (`runtimeVersion: { policy: 'fingerprint' }`). An update only reaches builds with the same fingerprint, so it can never load on a build that can't run it.

The iOS and Android native folders are generated by `expo prebuild` and are not committed. Change native settings in `app.config.ts` or a config plugin in `apps/mobile/plugins/`.

| Profile / channel | EAS environment | Database | Who uses it |
| --- | --- | --- | --- |
| `development` | `development` | Dev project | The "VineMe (Dev)" app (`com.pilotlight.vineme.dev`): Android APK, iOS through TestFlight. Opens PR updates by QR code and local Metro |
| `preview` | `preview` | Dev project | The "VineMe (Preview)" app (`com.pilotlight.vineme.preview`): a normal-looking app that always runs the latest `dev`, for demos and non-developer testers. Android APK, iOS through TestFlight |
| `production` | `production` | Production | App Store and Google Play users |

**What runs when** (only when `apps/mobile/**` or `packages/shared/**` changed):

1. **Every PR to `dev` or `main`** (`pr-preview.yml`): publishes an update to branch `pr-<number>` and comments on the PR with a QR code. Scan it with the VineMe (Dev) app to try the PR on your phone. If the PR changes native code, a new development build is made first. On Android, install the APK from the link in the comment. On iOS, the build is uploaded to TestFlight; update VineMe (Dev) from the TestFlight app.
2. **Merge to `dev`** (`dev-preview.yml`): sends the update to the `preview` channel, or makes a new preview build if native code changed (Android: APK on the build page; iOS: uploaded to TestFlight).
3. **Merge to `main`** (`release.yml`):
   - JavaScript-only change: the update goes to the `production` channel immediately.
   - Native change: EAS makes a store build for each platform and then **waits for approval** on the workflow run page on expo.dev. Approving it submits the build to App Store Connect / Google Play (the `production` submit profile). Release it to users from the store consoles as before.

**Rules that follow from OTA:**

- Apply production database migrations and Edge Functions **before** merging the release PR, because the JavaScript reaches users as soon as `main` moves. Keep them backward-compatible (Expand → Migrate → Contract, section 5).
- **Roll back** a bad update with `eas update:republish --channel production` pointing at the previous update group, or merge a fix. Rollbacks never need store review.
- **Feature gating:** wrap incomplete screens or API calls in **`supaflag`** (`useFeatureFlag` in `hooks/useFeatureFlag.ts`) so `dev` and `main` stay shippable.
- **Release tagging & hotfix rule:** tag each store build (for example `mobile-v2.0.4`). For an urgent store-review patch while `dev` has moved ahead, branch `release/mobile-x.y.z` from that tag. A JavaScript-only hotfix can go straight out as an update instead.

**One-off setup on expo.dev** (project `@tonaeko/vineme-mobile-app`):

- Connect the GitHub repository under Project settings → GitHub, and set the base directory to `apps/mobile`. Workflows don't run without this.
- Check that the `development`, `preview` and `production` environments hold the variables in [environment-setup.md](./environment-setup.md).
- App Store Connect API key and Google Play service account are stored in EAS credentials (both were used for earlier submissions).
- **iOS dev app on TestFlight (once):** `com.pilotlight.vineme.dev` needs its own app record in App Store Connect and App Store signing. From `apps/mobile`, run `eas build -p ios --profile development --submit` once and answer the prompts; EAS creates the App ID, certificate, profile and App Store Connect app. Then, in App Store Connect → VineMe (Dev) → TestFlight, add an internal testing group with automatic distribution and invite the team by email. No device registration is needed.
- **App Store Connect app IDs:** each iOS submit profile in `eas.json` needs `ios.ascAppId` (the app's Apple ID), because workflow submissions can't look it up without an Apple login. See [Mobile dev app](./mobile-dev-app.md#one-off-setup-we-did-dec-2026). Production is `6476884970`, preview `6844577553`, development `6844235431`.
- **iOS preview app on TestFlight (once):** the same for `com.pilotlight.vineme.preview`: run `eas build -p ios --profile preview --submit` once, then add an internal group with automatic distribution to App Store Connect → VineMe (Preview) → TestFlight. Until then, the iOS preview build on merge to `dev` fails at signing (Android is unaffected).

Installing the dev app, testers, and fixes for common build errors: [Mobile dev app and PR previews](./mobile-dev-app.md).

You can still run anything by hand: `npx eas-cli workflow:run .eas/workflows/release.yml`, `eas build`, `eas update --channel preview`.

---

## 5. Deploying Database Migrations & Edge Functions (`supabase/`)

1. **Author & lint locally:**
   - Generate migrations via `npm run db:migration:new <descriptive_snake_case_name>`, verify from scratch with `npm run db:reset`, and regenerate types with `npm run db:types`.
   - Follow **Expand → Migrate → Contract** ([CONTRIBUTING.md](../../CONTRIBUTING.md#independent-web--mobile-releases-why-one-shared-dev-branch)) so older live mobile builds keep working across app-store rollout windows: add new tables, views (`WITH (security_invoker = true)`), or nullable/defaulted columns first; only drop or rename live objects once older mobile builds are retired.
   - Run `node scripts/check-migration-compat.mjs <migration-file>` locally; CI (`supabase-gate`) runs this automatically before `supabase start`. Intentional Contract-phase cleanups require `-- allow-breaking-migration: <reason>` (at least 10 characters).
2. **Apply to `dev` & `main`:**
   - Migrations and Edge Functions are not applied automatically yet: the dev project is updated by hand after merges to `dev`, and production on release. _TODO: confirm who applies production migrations and how (production's migration history doesn't match the repo, so `supabase db push` can't be used as is)._
   - Detailed SQL & Edge Function checklists: [database-migrations.md](./database-migrations.md) and [edge-functions.md](./edge-functions.md).
