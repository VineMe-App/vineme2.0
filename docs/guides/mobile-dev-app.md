# Mobile dev app and PR previews

> **Summary.** How to get the "VineMe (Dev)" app on your phone, try a pull request on it with the QR code, and fix the problems we hit while setting this up (Dec 2026). For how releases work, see [Deployment §4](./deployment.md) and [ADR-0023](../decisions/0023-ota-updates-and-eas-workflows.md).

::: tip Just want to try a PR?
[Test a PR on your phone](./test-a-pr-on-your-phone.md) is the five-step version. This page is the reference for the apps, TestFlight and build errors.
:::

## What the dev app is

"VineMe (Dev)" (`com.pilotlight.vineme.dev`) is a separate app from the live VineMe app. Both can sit side by side on a phone. It is a **development build**: it contains the native code but downloads its JavaScript from somewhere else. That can be either:

- an **update** published by EAS (what the QR code on a PR points at), or
- **Metro** on your own computer (`npm run dev:mobile`). See [Run the app from your laptop](./run-the-app-from-your-laptop.md) for the steps by cable, over Wi-Fi and on iOS.

It talks to the dev Supabase project (dummy data only), not production.

There is also **"VineMe (Preview)"** (`com.pilotlight.vineme.preview`). It looks and behaves like the live app, with no developer launcher and no QR codes, and always runs whatever is on `dev` (updated over the air on each merge). Use it for demos, church staff and other testers who aren't developers. It also uses the dev database, so sign in with one of the [test accounts](./dummy-data.md#hosted-dev-project) and OTP `123456` (there is no 🐞 menu in this app). Install it the same way: Android APK from the build page of the latest "Dev preview" workflow run on expo.dev, iOS from TestFlight (App Store Connect → VineMe (Preview)).

To see which code a phone is running, scroll to the bottom of the **Profile** tab: it shows the version, the update channel and either the short update ID or "built-in" (the code the build shipped with). An over-the-air update downloads when the app opens and applies the next time it opens, so close and reopen the app twice after a merge.

| App | Runs | Use it for |
| --- | --- | --- |
| VineMe (Dev) | Any PR, by QR code, or your laptop's code | Developers trying work in progress |
| VineMe (Preview) | Latest `dev` | Demos and testers, away from a laptop |
| VineMe | Latest `main` (production) | Real users |

The live app from the App Store or Play Store can't open these QR codes, and neither can Expo Go. Only the dev app can.

## Install it

**Android:** open the latest PR comment from the Expo bot and tap the Android link in the **Builds** row. Install the APK (allow installs from your browser if asked). If you had an older dev app installed, uninstall it first.

**iOS:** install **TestFlight** from the App Store and accept the TestFlight invite email. Then install VineMe (Dev) from TestFlight. You need to be added as an internal tester first (below). New dev builds arrive in TestFlight automatically.

## Try a pull request

Expo runs the workflow from the PR’s head commit when you open, reopen or push to the PR. The Events branch includes every target and file type. Branches with the older workflow still limit previews to mobile, shared or lockfile changes targeting `dev` or `main`. Expo skips forks.

1. Open the PR on GitHub. The Expo bot comments when the **PR preview** workflow finishes.
2. Scan the **Updates** QR code with the phone camera and open it in VineMe (Dev). Or open VineMe (Dev) and scan from its launcher.
3. The app downloads that PR's JavaScript and restarts with it.

A PR that only changes JavaScript publishes in a few minutes. A PR that changes native code (new native library, permission, most `app.config.ts` changes) makes a new dev build first. That build goes through the EAS queue (often 30 to 60 minutes) and, on iOS, through TestFlight processing. Install the new build before scanning, otherwise the update won't load (it's for a different fingerprint).

## Design system showcase

To check the shared components and theme tokens on a phone, open VineMe (Dev), tap 🐞 → **Styles** → **Design system**. It shows every colour, type style, spacing step, radius and shadow from the theme, then each component in `src/components/ui/` with its variants and states (disabled, loading, error and so on). Press a component to see its pressed state. The **Dark mode** switch at the top changes only this screen.

It works signed in or out, and on any PR you've opened by QR code, so you can check a component change before it merges. It isn't in VineMe (Preview) or the live app. The tokens shown come from the code theme (`src/theme/`), not from `DESIGN.md`; where the two differ, `DESIGN.md` is right.

## Who owns what

| Thing | Where | Who can change it |
| --- | --- | --- |
| EAS project `@tonaeko/vineme-mobile-app` | expo.dev | Members of the `tonaeko` Expo organisation |
| Apple Developer account, App Store Connect, TestFlight | appstoreconnect.apple.com | The Apple account holder. It is an **Individual** membership, so there is no team: others can only be added as App Store Connect **users** (Users and Access). _TODO: confirm who else has been added._ |
| Google Play Console | play.google.com/console | Play Console users. EAS submits with a stored service account key |
| Signing certificates and profiles | EAS credentials | Managed by EAS; created on first build |

Anything that needs an Apple login (first iOS build of a new bundle ID, TestFlight groups, store releases) has to be done by someone on the Apple account.

## TestFlight internal testers

In App Store Connect → Apps → **VineMe (Dev)** (check the bundle ID; the live app is a different record) → TestFlight:

1. Under **Internal Testing**, open the group or create one with **+**. Tick **Enable automatic distribution** so every new build goes to the group.
2. Add testers. They must be App Store Connect users first (Users and Access).
3. If a build was processed before the group existed, add it by hand: the group's **Builds** tab → **+**.

A build marked **Ready to Submit** is fine for internal testers. That status is only about Apple's review for *external* testers.

Export compliance: the app only uses standard (exempt) encryption. `app.config.ts` sets `ios.config.usesNonExemptEncryption: false`, so Apple doesn't ask on each build. If it does ask, answer "None of the algorithms mentioned above".

## One-off setup we did (Dec 2026)

Recorded so it can be repeated for a new app or a new Apple account.

1. **EAS ↔ GitHub:** expo.dev → project settings → GitHub, connect `VineMe-App/vineme2.0`, base directory `apps/mobile`.
2. **iOS dev app record and signing:** the first build of a new bundle ID has to be run by hand by the Apple account holder, because EAS needs an Apple login to create the App ID, certificate, provisioning profile and App Store Connect app. On an up-to-date checkout of a branch that has these workflows:

   ```bash
   git checkout -- package-lock.json   # drop any local lockfile changes
   npm ci                              # repo root
   cd apps/mobile
   npx eas build -p ios --profile development --submit
   ```

   Use `npx eas` (the project's eas-cli), not a global `eas`. Answer yes to logging in to Apple and to generating a certificate and profile.
3. **App Store Connect app ID in `eas.json`:** workflow submissions run without an Apple login, so each submit profile needs the app's Apple ID (App Store Connect → the app → App Information → Apple ID, a number; not a secret). Add it as `submit.<profile>.ios.ascAppId` in `apps/mobile/eas.json`. VineMe (Dev) is `6844235431`, VineMe (Preview) is `6844577553` and the live VineMe app (`production`) is `6476884970`. Without the right ID, an interactive `eas submit` may offer the wrong app: Apple then rejects the build with ITMS-90054 ("bundle identifier cannot be changed"), which is harmless but wastes a build.
4. **TestFlight group** as above.
5. **Preview app:** repeat steps 2 to 4 with `--profile preview` for `com.pilotlight.vineme.preview` ("VineMe (Preview)").

After that, the PR workflow builds and uploads iOS by itself.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `eas build` asks you to **select devices for an ad-hoc build** or to register devices | Your checkout is on a branch where the development profile still uses internal (ad-hoc) iOS distribution | Cancel. Switch to the up-to-date branch (`dev` once the release pipeline is merged), `npm ci`, run again. `apps/mobile/eas.json` should show `"distribution": "store"` under `development.ios` |
| `Cannot read properties of undefined (reading 'CommonJS')` | A stale or global eas-cli, or `node_modules` out of step with the lockfile | `npm ci` at the root, then use `npx eas …` from `apps/mobile` |
| Build fails with **Runtime version mismatch**, or the runtime shows as `file:fingerprint` | `expo-updates` isn't installed locally (`npm install` instead of `npm ci`), or a config value differs between the workflow runner and the build server | `npm ci`. Values that legitimately differ (the Google Maps keys) are left out of the fingerprint in `apps/mobile/fingerprint.config.js`. If a new env-dependent value causes it, add it there |
| iOS build: **no credentials suitable for internal distribution** | The bundle ID has never been built or signed | Do the one-off iOS step above |
| `package-lock.json` shows as changed after installing | `npm install` rewrites the lockfile with your machine's npm | Use `npm ci`. Don't commit lockfile changes unless you changed a dependency on purpose |
| QR code opens nothing, or the live app / Expo Go can't open it | Only VineMe (Dev) can open PR updates | Install the dev app (above) |
| QR code opens but the update doesn't load | The installed dev build has a different native fingerprint from the PR | Install the build from the same PR comment (Android) or the latest TestFlight build (iOS) |
| Workflow submit fails at **Prepare credentials**: `eas-cli failed to resolve submission config` | The submit profile has no `ascAppId` | Add the app's Apple ID to `eas.json` (one-off step 3) |
| iOS build fails in Xcode: `sentry-cli` **Auth token is required** | The EAS environment for that profile has no `SENTRY_AUTH_TOKEN` (source map upload) | On expo.dev → Environment variables, give `SENTRY_AUTH_TOKEN` (a Sentry auth token, secret visibility) to that environment too |
| Workflow fails straight away with a billing or usage error | The Expo account has used its build or workflow minutes for the month | Ask Jacob or Olly. Runs work again when the plan renews or is upgraded |
| PR comment hasn't appeared | The workflow is still queued; queues can take 30+ minutes | Check the run on expo.dev → project → Workflows |
| PR workflow: **TestFlight jobs that submit an EAS build require a paid plan** | The `testflight` job type with `build_id` is paid-only | The workflow uses the `submit` job instead. To upload a build by hand: `npx eas submit -p ios --profile development --id <build id>` from `apps/mobile` |
| Build stuck at **Ready to Submit**, not in TestFlight | It isn't in an internal group | Add it to the group (above) |
| Email links from the dev app open `localhost` | The dev Supabase project's Site URL / Redirect URLs weren't copied from production | See [Dev Supabase auth settings](./runbooks/dev-supabase-auth-settings.md) |
