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
- The Supabase GitHub branching integration on production is connected. Opening a PR creates a preview branch on the production organisation (billed per branch hour), built from the repo's migrations and `seed.sql`. Production's migration history was repaired on 8 Dec 2026 to match the repo (see §5), so its persistent `main` branch may still show the old "migrations failed" status until it is next rebuilt. On 7 Dec 2026 the preview branches for PRs #456-#458 ran all migrations, `seed.sql` and the Edge Functions successfully, with a "service health check failed" warning.
- The `Supabase Deploy` workflow (`.github/workflows/supabase-deploy.yml`) applies migrations and deploys Edge Functions to the dev project on every merge to `dev` that touches `supabase/` (see §5).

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
   - The **`Supabase Deploy`** workflow (`.github/workflows/supabase-deploy.yml`) applies migrations automatically. Don't run them by hand or through an agent's Supabase connector, or the migration history drifts again.
     - **Merge to `dev`:** applies new migrations to the dev project and deploys every Edge Function to it.
     - **Merge `dev` into `main` (release):** the production job waits for approval in the `supabase-production` GitHub Environment. The run's "Show pending migrations" step lists exactly what it will apply. Once approved, it applies them. It does not deploy Edge Functions to production. Do that by hand ([edge-functions.md](./edge-functions.md)), and never deploy `dev-impersonate-user` there.
     - Both jobs run `supabase db push --include-all`, so a migration merged after a newer one has shipped (out of timestamp order) is still applied, not rejected.
     - If a run fails, nothing after the failing migration is applied. Fix it with a new migration on `dev`; never edit a migration that has already run.
   - **One-time setup** (repo admin, Settings > Environments): create `supabase-dev` and `supabase-production`, each with secrets `SUPABASE_ACCESS_TOKEN` (a Supabase personal access token from someone in that project's org) and `SUPABASE_DB_PASSWORD` (that project's database password). Give `supabase-production` a required reviewer and limit it to the `main` branch. In Supabase (production > Project Settings > Integrations > GitHub), keep **Deploy to production** off, or migrations would be applied twice. Preview branches can stay on.
   - **Production migration history (repaired 8 Dec 2026):** `supabase_migrations.schema_migrations` on production now lists exactly the repo migrations it has. The 115 entries from before the repo's migrations were squashed were removed. A copy of the old log is in `supabase_migrations.schema_migrations_backup_20261208`. Four repo migrations are not on production yet and will run on the next release: `20261010120000` (group leader reminder cron) and the three `20261122*` RLS and `user_safeguarding` migrations. `20261122120200` drops `users.is_vulnerable`, so check older mobile builds no longer read it before approving that release.
   - The Clergy Dashboard views (`20261120170000`, `20261120180000`, `20261123150000`) were applied to production by hand on 8 Dec 2026. The dashboard had been failing there because those views were missing.
   - Detailed SQL & Edge Function checklists: [database-migrations.md](./database-migrations.md) and [edge-functions.md](./edge-functions.md).
