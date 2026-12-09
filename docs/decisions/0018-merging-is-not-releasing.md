# ADR-0018: Merging is not releasing: web ships with `main`, mobile ships on purpose

- **Status:** Proposed; the mobile part is superseded by [ADR-0023](./0023-ota-updates-and-eas-workflows.md) if that is accepted (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** web, mobile, infra
- **Related:** [guides/deployment.md](../guides/deployment.md), [ADR-0012](./0012-one-dev-branch-and-release-to-main.md)

## Context

The website deploys continuously, but mobile apps go through store review and stay installed for months. One release process can't fit both.

## Decision

- **Web** ships when a release PR from `dev` merges into `main`: Vercel deploys production automatically. Mobile-only commits skip the web build.
- **Mobile** ships deliberately: someone runs `eas build --profile production` and `eas submit` by hand (there are no EAS Workflows or GitHub Actions for mobile builds in the repo), then tags the commit, for example `mobile-v2.0.4`. The app has no `expo-updates`, so there are no over-the-air updates: every fix needs a store build. An urgent store fix while `dev` has moved on is branched as `release/mobile-x.y.z` from the tag.
- **Database** changes are applied to production as part of a release, before the app version that needs them goes out ([ADR-0017](./0017-keep-dev-shippable.md)).
- Releases are announced in **#tech**.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Web on merge, mobile on purpose (chosen) | Fast web, controlled mobile | Two processes to know |
| Auto OTA updates from `main` | Mobile fixes reach users faster | Risky with store review and old builds |

## Consequences

- **Good:** a merge to `dev` never surprises users.
- **Trade-off:** someone has to run the mobile release steps.
- **Open question:** who decides when `dev` is released to `main`, and how often?
- **Possible follow-up:** EAS Workflows in the repo, with `expo-updates`, for per-PR preview builds and repeatable store releases. Not decided yet.
