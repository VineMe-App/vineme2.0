# Test a PR on your phone

> **Summary.** Every pull request within this repository that includes the updated preview workflow gets a QR code, including web-only changes. Scan it with the VineMe (Dev) app and you're running that PR's code.

```mermaid
flowchart LR
  PR["PR opened<br/>or updated"] --> EAS["Expo builds<br/>an update"]
  EAS --> C["Expo bot comments<br/>with QR codes"]
  C --> S["📷 Scan with<br/>VineMe (Dev)"]
  S --> T["✅ Try the change"]
```

## Before you start

You need **VineMe (Dev)** on your phone. It's a separate app from the live VineMe, and it's the only app that can open PR codes.

::: details Android: install VineMe (Dev)
Open any recent PR comment from the Expo bot. In the **Builds** table, tap **Install** on the Android row. Allow installs from your browser if asked.
:::

::: details iPhone: install VineMe (Dev)
Ask Olly to add you as a TestFlight tester. Accept the email invite, install **TestFlight** from the App Store, then install VineMe (Dev) from it. New builds arrive by themselves.
:::

## Steps

1. Open the PR on GitHub and find the comment from the **expo** bot. It appears a few minutes after each push.
2. Scroll to the **Updates** table and click **Open QR Code** on the row for your phone (iOS or Android).
3. Scan it with your phone's camera and open the link in VineMe (Dev).
4. The app restarts with the PR's code. Tap 🐞 → **Users** and sign in as a test person, such as Alex Admin or Lee Leader ([who's who](./dummy-data.md)).
5. Check each acceptance criterion in the issue, and note in the PR what you tried.

![The expo bot comment on a PR. The Updates table has one row for iOS and one for Android, each with an Open QR Code button.](/screenshots/expo-pr-comment.png)

::: tip The database is fake
Regular previews use the dev database. [Connected Events previews](../features/events/README.md#connect-the-isolated-events-project) use a separate database with the same fictional accounts. Use the test phone numbers and codes there.
:::

::: warning If the PR changes native code
A new native library, a permission or most `app.config.ts` changes mean the PR needs its own build of VineMe (Dev). The **Builds** table in the comment shows it. Install that build first (the Android **Install** link, or the newest build in TestFlight), then scan.
:::

## If it doesn't work

::: details No Expo comment on the PR
The PR may not touch `apps/mobile/` or `packages/shared/`, so there's nothing to preview. Otherwise the build is still queued or failed: check the run on expo.dev → Workflows. If the Expo account has run out of minutes, previews stop until the plan renews.
:::

::: details The QR code opens nothing
Only VineMe (Dev) can open it. The live app and Expo Go can't.
:::

::: details The app opens but the update doesn't load
Your VineMe (Dev) build doesn't match the PR's native code. Install the build from the same comment (Android) or the latest TestFlight build (iPhone).
:::

More fixes: [Mobile dev app › Troubleshooting](./mobile-dev-app.md#troubleshooting).

## Related

- [How we work](./how-we-work.md): where testing fits in the life of a change
- [Mobile dev app and PR previews](./mobile-dev-app.md): the apps, TestFlight and build errors in full
