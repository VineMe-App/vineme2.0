# Deployment and releases

> **Summary.** How code, database migrations, and Edge Functions move safely from local development through Preview QA to Production across Next.js (Vercel), Expo (EAS), and Supabase.

::: tip Most people only need the short version
[How we work › Releasing to users](./how-we-work.md#_9-releasing-to-users) covers a release in one diagram and three steps. This page is the full reference.
:::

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
| **Web (`apps/web`)** | `npm run dev:web` (`apps/web/.env.local`) | Vercel Preview deployments on PRs (dev database). Merges to `dev` deploy to the `staging` environment instead, on the **production** database ([below](#website-staging-real-data)) | Vercel Production deployment (auto when `dev` merges into `main`) |
| **Mobile (`apps/mobile`)** | `npm run dev:mobile` / EAS `development` profile (`com.pilotlight.vineme.dev`) | PR updates opened in the dev build; `preview` channel and internal builds on merge to `dev` | `production` channel OTA update, or a store build submitted after approval (`release.yml`) |
| **Database & Edge Functions (`supabase/`)** | Local Supabase CLI (`supabase start`, `npm run db:reset`, `supabase/seed.sql`) | Dev Supabase project `iacvrqgbtfnqkfserxmo` (free org "VineMe Dev", dummy data only; [ADR-0011](../decisions/0011-separate-dev-supabase-project.md)) | Supabase Production project (Pro plan; migrations and changed Edge Functions applied by the `Release` workflow after approval; see §5) |

Env var locations per environment: [environment-setup.md](./environment-setup.md).

---

## 2. Keeping Preview & QA safe

> [!WARNING]
> **Never leave Vercel Preview (`dev`) pointing at the Production Supabase database.** Testing an in-progress PR or QA'ing `Ready for QA` issues against Production exposes real church member personal data and prevents testing SQL migrations safely before release.

**Current setup (separate dev project, [ADR-0011](../decisions/0011-separate-dev-supabase-project.md)):**

- Previews use the **VineMe Dev Database** project (`iacvrqgbtfnqkfserxmo`), which holds only [dummy data](./dummy-data.md). It is in its own free Supabase organisation, so access to it gives no access to production.
- **Expo:** the `preview` and `development` EAS environments set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to the dev project. Production values are scoped to the `production` environment only. Each profile in `eas.json` names its `environment` explicitly. The `development` environment was checked on 7 Dec 2026 from a build log, and `preview` on 18 Dec 2026: the VineMe (Preview) app signs in to the dev project with the seeded test numbers.
- **Vercel** (`vineme-website`, set up 18 Dec 2026, issue #518):

  | Variable | Production | Preview and Development |
  | --- | --- | --- |
  | `NEXT_PUBLIC_SUPABASE_URL` | production project | dev project `iacvrqgbtfnqkfserxmo` |
  | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | production anon key | dev project's publishable key (`sb_publishable_…`, not secret) |
  | `SUPABASE_SERVICE_ROLE_KEY` | production (sensitive) | not set |
  | `SENDGRID_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_NOTIFY_EMAILS` | set (sensitive) | not set |

  Previews have no service role key or SendGrid key, so the contact form (`/api/contact`) doesn't send from a preview link. That's deliberate: a preview can't bypass RLS or email real people.

### Website staging (real data)

Real data is messy, and it shows design problems that dummy data hides. So there is one exception to the rule above: the Vercel custom environment **`staging`** (set up 19 Dec 2026, issue #551).

- **What runs there:** only code merged to `dev`, which has been reviewed. Vercel deploys every merge to `dev` that changes the web app to `staging` (branch tracking `dev`). PR previews never use it. Because of this, `dev` itself no longer gets a dummy-data Preview deployment.
- **Data:** the production Supabase project, through `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the production publishable key) set on `staging` only. There's no service role key, SendGrid key or PostHog key, so it can't bypass RLS, send contact-form email or send analytics. RLS shows each person only what they'd see in the live dashboard, and no data is copied.
- **Who can open it:** Vercel team members only (Standard Deployment Protection; the team is Jacob and Olly). There's no custom domain, because custom domains skip protection. Don't make Vercel share links for staging, and remember that anyone added to the Vercel team gets staging access too.
- **Address:** `vineme-website-env-staging-vineme.vercel.app` (Vercel login needed). Sign in with your normal production account. Production sends email sign-in codes, so no Supabase redirect URL is needed.
- **Everything is real.** Approving a join request, writing a note or editing a group on staging changes production and can notify real people.
- **Schema lag:** staging runs `dev` code on production's schema, which is behind `dev` until the next release applies the migrations. A page that breaks on staging may just be waiting for a migration; check the pending list in the last `Release` run summary.
- Sentry tags staging errors `staging` (from `VERCEL_TARGET_ENV`), so they don't count as production.

Use it as the last check before a release: open the dashboard and website on staging and look for layouts that break with real names, counts and missing photos.
- The Supabase GitHub branching integration on production is connected. Opening a PR creates a preview branch on the production organisation (billed per branch hour), built from the repo's migrations and `seed.sql`. Production's migration history was repaired on 8 Dec 2026 to match the repo (see §5), so its persistent `main` branch may still show the old "migrations failed" status until it is next rebuilt. On 7 Dec 2026 the preview branches for PRs #456-#458 ran all migrations, `seed.sql` and the Edge Functions successfully, with a "service health check failed" warning.
- The `Supabase Deploy` workflow (`.github/workflows/supabase-deploy.yml`) applies migrations and deploys Edge Functions to the dev project on every merge to `dev` that touches `supabase/` (see §5).

---

## 3. Deploying Web (`apps/web`)

1. **Pull Requests & `dev`:** Every PR builds a **Vercel Preview URL** on the dev database. Authors of Standard (`risk:standard`) PRs verify UI changes on the Preview URL before merging manually to `dev`. Each merge to `dev` then deploys to [website staging](#website-staging-real-data), on real data.
2. **Release to Production (`dev` → `main`):**
   - Check the website and dashboard on [staging](#website-staging-real-data) with real data first.
   - Open a release PR from `dev` into `main` (always use **Create a merge commit**).
   - If GitHub says the PR has conflicts that `git merge origin/main` on your machine doesn't show, release from a branch instead. GitHub's conflict check doesn't follow renamed files (the first release after the monorepo move hits this on `app.config.ts`). Cut `release/<yyyy-mm-dd>` from `dev`, run `git merge origin/main` (it should change no files), push, and open the release PR from that branch into `main`. Delete the branch after the merge. This is the one place where merging `main` in is fine, because the branch never goes back into `dev`.
   - Ensure `test (20.x)`, `supabase-gate`, `codeowner-gate` (enforcing Code Owner approval on `CODEOWNERS` paths when not authored by `@hugheshallettj` or `@tomoakley`), and **1 approving review** pass. The `Protect main branch` ruleset doesn't require the branch to be up to date: `main` gets a merge commit on every release that never goes back to `dev`, so a release PR would otherwise always be "out of date". Don't press "Update branch" on a release PR, because it would merge `main` into `dev`.
   - Vercel automatically builds and promotes `apps/web` to production on merge, using its Ignored Build Step (`git diff HEAD^ HEAD --quiet -- . ../../packages/shared`) so mobile-only commits skip unnecessary web builds.
3. **Post-release:** Confirm no new spikes appear in `#sentry-alerts` (`vineme-web`), then move verified `Ready for QA` issues on `VineMe 3.0` to `Done`.

---

## 4. Deploying Mobile (`apps/mobile`)

Mobile releases run on **EAS Workflows** in `apps/mobile/.eas/workflows/` ([ADR-0023](../decisions/0023-ota-updates-and-eas-workflows.md)). The app uses `expo-updates`, so JavaScript and image changes reach installed apps over the air (OTA): the app downloads the update in the background and uses it on the next launch. Changes to native code (a new native library, a permission, an SDK upgrade, most `app.config.ts` changes) still need a new store build. EAS tells the two apart with a **fingerprint** of the native project (`runtimeVersion: { policy: 'fingerprint' }`). An update only reaches builds with the same fingerprint, so it can never load on a build that can't run it. Keep database settings out of `app.config.ts`: they would change the fingerprint, and a preview on another database (such as Events) could not open in the installed app.

The iOS and Android native folders are generated by `expo prebuild` and are not committed. Change native settings in `app.config.ts` or a config plugin in `apps/mobile/plugins/`.

| Profile / channel | EAS environment | Database | Who uses it |
| --- | --- | --- | --- |
| `development` | `development` | Dev project | The "VineMe (Dev)" app (`com.pilotlight.vineme.dev`): Android APK, iOS through TestFlight. Opens PR updates by QR code and local Metro |
| `preview` | `preview` | Dev project | The "VineMe (Preview)" app (`com.pilotlight.vineme.preview`): a normal-looking app that always runs the latest `dev`, for demos and non-developer testers. Android APK, iOS through TestFlight |
| `production` | `production` | Production | App Store and Google Play users |

### When the workflows run

[Events preview setup](../features/events/README.md#connect-the-isolated-events-project) describes the isolated mobile backend and branch-specific dashboard settings for PRs targeting `feat/597-events`.

1. **Every same-repository PR** with `pr-preview.yml` from this branch publishes an update to branch `pr-<number>` and comments on the PR with a QR code. Scan it with the VineMe (Dev) app to try the PR on your phone. If the PR changes native code, a new development build is made first. On Android, install the APK from the link in the comment. On iOS, the build is uploaded to TestFlight; update VineMe (Dev) from the TestFlight app.
2. **Merge to `dev`** touching mobile, shared code or the lockfile (`dev-preview.yml`, excluding Markdown) sends the update to the `preview` channel, or makes a new preview build if native code changed (Android: APK on the build page; iOS: uploaded to TestFlight).
3. **Merge to `main`** (`release.yml`, started by the GitHub `Release` workflow once any production migrations are applied, see §5):
   - JavaScript-only change: the update goes to the `production` channel immediately.
   - Native change: EAS makes a store build for each platform and then **waits for approval** on the workflow run page on expo.dev. Approving it submits the build to App Store Connect / Google Play (the `production` submit profile). Release it to users from the store consoles as before.

**Rules that follow from OTA:**

- The mobile release waits for the production migrations: the GitHub `Release` workflow applies them first (after approval) and only then starts the EAS `Release` workflow. If the migrations fail or the approval is rejected, no update or store build goes out. Migrations must still keep working for app versions people already have (Expand → Migrate → Contract, section 5). Changed Edge Functions are deployed in the same step, before the mobile release starts.
- **The first release is a store build.** The app in the stores today has no `expo-updates`, so it can't load an OTA update. The first release from this repo must make new store builds (native code has changed, so the fingerprint differs and EAS builds them), and Olly then releases them from the store consoles. Later JavaScript-only releases go out as updates.
- **Roll back** a bad update with `eas update:republish --channel production` pointing at the previous update group, or merge a fix. Rollbacks never need store review.
- **Feature gating:** wrap incomplete screens or API calls in **`supaflag`** (`useFeatureFlag` in `hooks/useFeatureFlag.ts`) so `dev` and `main` stay shippable.
- **Release tagging & hotfix rule:** tag each store build (for example `mobile-v2.0.4`). For an urgent store-review patch while `dev` has moved ahead, branch `release/mobile-x.y.z` from that tag. A JavaScript-only hotfix can go straight out as an update instead.

**One-off setup on expo.dev** (project `@tonaeko/vineme-mobile-app`):

- Connect the GitHub repository under Project settings → GitHub, and set the base directory to `apps/mobile`. Workflows don't run without this.
- Check that the `development`, `preview` and `production` environments hold the variables in [environment-setup.md](./environment-setup.md).
- App Store Connect API key and Google Play service account are stored in EAS credentials (both were used for earlier submissions).
- **iOS dev app on TestFlight (once):** `com.pilotlight.vineme.dev` needs its own app record in App Store Connect and App Store signing. From `apps/mobile`, run `eas build -p ios --profile development --submit` once and answer the prompts; EAS creates the App ID, certificate, profile and App Store Connect app. Then, in App Store Connect → VineMe (Dev) → TestFlight, add an internal testing group with automatic distribution and invite the team by email. No device registration is needed.
- **App Store Connect app IDs:** each iOS submit profile in `eas.json` needs `ios.ascAppId` (the app's Apple ID), because workflow submissions can't look it up without an Apple login. See [Mobile dev app](./mobile-dev-app.md#one-off-setup-we-did-dec-2026). Production is `6476884970`, preview `6844577553`, development `6844235431`.
- **iOS preview app on TestFlight (once):** the same for `com.pilotlight.vineme.preview`: run `eas build -p ios --profile preview --submit` once, then add an internal group with automatic distribution to App Store Connect → VineMe (Preview) → TestFlight. Done on 17 Dec 2026 (TestFlight build 4).
- **Android preview app in Firebase (once):** Android push needs a client for each package name in `google-services.json`. The preview package `com.pilotlight.vineme.preview` was added to the Firebase project "Vineme" on 18 Dec 2026, and the file uploaded again as the EAS file variable `GOOGLE_SERVICES_JSON_2` ([environment setup](./environment-setup.md#mobile-app)). Without that client, the Android preview build fails.

Installing the dev app, testers, and fixes for common build errors: [Mobile dev app and PR previews](./mobile-dev-app.md).

You can still run anything by hand: `npx eas-cli workflow:run .eas/workflows/release.yml --ref main`, `eas build`, `eas update --channel preview`. To re-run only the mobile part of a release, run the GitHub `Release` workflow from the Actions tab with **Start the EAS mobile release** ticked.

- **`mobile-release` GitHub environment (once):** Settings > Environments > New environment `mobile-release`, limited to `main`, with secret `EXPO_TOKEN`: an Expo robot access token with access to the project (expo.dev > the account > Access tokens > Robot users). The GitHub `Release` workflow uses it to start the EAS release.

---

## 5. Deploying Database Migrations & Edge Functions (`supabase/`)

1. **Author & lint locally:**
   - Generate migrations via `npm run db:migration:new <descriptive_snake_case_name>`, verify from scratch with `npm run db:reset`, and regenerate types with `npm run db:types`.
   - Follow **Expand → Migrate → Contract** ([CONTRIBUTING.md](../../CONTRIBUTING.md#independent-web--mobile-releases-why-one-shared-dev-branch)) so older live mobile builds keep working across app-store rollout windows: add new tables, views (`WITH (security_invoker = true)`), or nullable/defaulted columns first; only drop or rename live objects once older mobile builds are retired.
   - Run `node scripts/check-migration-compat.mjs <migration-file>` locally; CI (`supabase-gate`) runs this automatically before `supabase start`. Intentional Contract-phase cleanups require `-- allow-breaking-migration: <reason>` (at least 10 characters). On PRs and pushes to `main`, CI skips migrations that are identical on `dev` (`scripts/skip-migrations-on-dev.sh`), because each was checked on its own PR into `dev`. A migration that isn't on `dev`, such as a hotfix straight into `main`, is still checked.
2. **Apply to the Events integration branch**
   - Every push to `feat/597-events` starts **Supabase Events Deploy**. It serialises runs, checks that the 53-migration baseline and core Events tables are present, previews pending migrations and applies them only to VineMe Events (`blcdwyxczkirobopldif`). The CLI uses the `supabase-dev` environment’s organisation token to obtain a short-lived login. That token needs project and pooler read access plus database write access to the Events project.
   - The workflow leaves seed data, Vault settings, Auth configuration and Edge Functions alone. A push with no pending migrations is a no-op. If the job fails, check the dry run and project permissions, fix the cause and rerun it. Never substitute another project's password. Retire the workflow with the temporary database.
3. **Apply to `dev` & `main`:**
   - Migrations are applied automatically. Don't run them by hand or through an agent's Supabase connector, or the migration history drifts again.
     - **Merge to `dev`:** the **`Supabase Deploy`** workflow (`.github/workflows/supabase-deploy.yml`) applies new migrations to the dev project and deploys every Edge Function to it.
     - **Merge `dev` into `main` (release):** the **`Release`** workflow (`.github/workflows/release.yml`) runs on every merge to `main`. First `plan-production` runs a dry run against production and writes the pending migrations, and the Edge Functions that changed since the last release, to the run's summary page. If there are any, `deploy-production` waits for approval in the `supabase-production` GitHub Environment. Read the summary, then approve; it applies the migrations, then deploys each changed function by name ([edge-functions.md](./edge-functions.md#deploying)). `dev-impersonate-user` is never deployed there. If nothing is pending, no approval is asked for. Then `mobile-release` starts the mobile release (section 4) if the app changed.
     - Both jobs run `supabase db push --include-all`, so a migration merged after a newer one has shipped (out of timestamp order) is still applied, not rejected.
     - If a run fails, nothing after the failing migration is applied. Fix it with a new migration on `dev`; never edit a migration that has already run.
   - **One-time setup** (repo admin, Settings > Environments): create `supabase-dev` and `supabase-production`, each with secrets `SUPABASE_ACCESS_TOKEN` (a Supabase personal access token from someone in that project's org) and `SUPABASE_DB_PASSWORD` (that project's database password). Give `supabase-production` a required reviewer and limit it to the `main` branch. Also create `supabase-production-plan` with the same two production secrets, no reviewer, limited to `main`: it only runs the dry run that lists pending migrations before the approval. Without it, the plan job says so in the summary and always asks for approval. In Supabase (production > Project Settings > Integrations > GitHub), keep **Deploy to production** off, or migrations would be applied twice. Preview branches can stay on.
   - **Production migration history (repaired 8 Dec 2026):** `supabase_migrations.schema_migrations` on production now lists exactly the repo migrations it has. The 115 entries from before the repo's migrations were squashed were removed. A copy of the old log is in `supabase_migrations.schema_migrations_backup_20261208`. Repo migrations from `20261010120000` onwards (the group leader reminder cron, the `20261122*` RLS and `user_safeguarding` migrations, and the December fixes) are not on production yet and will run on the next release. `20261122120200` drops `users.is_vulnerable`; the live 2.0.x app on `main` doesn't read it (checked 17 Dec 2026).
   - The Clergy Dashboard views (`20261120170000`, `20261120180000`, `20261123150000`) were applied to production by hand on 8 Dec 2026. The dashboard had been failing there because those views were missing.
   - Detailed SQL & Edge Function checklists: [database-migrations.md](./database-migrations.md) and [edge-functions.md](./edge-functions.md).
