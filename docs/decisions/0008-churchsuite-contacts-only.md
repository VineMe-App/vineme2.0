# ADR-0008: ChurchSuite sync is contacts only; group membership lives in VineMe

- **Status:** Accepted (agreed at the 21 Nov 2026 kickoff; confirmed by Olly, 3 Dec 2026)
- **Date:** 2026-11-21
- **Deciders:** Olly, Jacob, Aonghas, Dan (kickoff session)
- **Scope:** integrations, db
- **Related:** [ADR-0005](./0005-churchsuite-source-of-truth-for-vulnerable-flag.md), [ADR-0007](./0007-keep-own-database.md), [features/churchsuite](../features/churchsuite/README.md)

## Context

VineMe already matches or creates a ChurchSuite contact for each user (`create-churchsuite-contact`, triggered when `users.church_id` is set). It tags the contact "VineMe (created)" or "VineMe (matched)" and never overwrites an existing contact's details. The question was whether to sync group membership as well.

ChurchSuite's API can't create groups (reported by the team; _TODO: link the API docs_), so VineMe groups can't be mirrored there automatically.

## Decision

- The ChurchSuite sync covers **contacts and tags only**: matching or creating contacts, the VineMe tags, and the Vulnerable Person flag (ADR-0005). This lets churches use ChurchSuite for things like email communications.
- **Only people who signed up to VineMe themselves are synced.** Referred people who haven't signed up are never pushed to ChurchSuite ([ADR-0010](./0010-separate-group-members-from-user-accounts.md)).
- **Group membership lives in VineMe.** ChurchSuite's groups API doesn't let us sync groups, so we can't sync memberships either. Instead VineMe gives churches a good interface for managing groups and memberships itself.
- Churches that want group records in ChurchSuite can use the existing CSV export (`export-groups-csv`), which produces ChurchSuite import files.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Contacts only (chosen) | Fits what the API allows. Small surface to keep correct | Church office has to import CSVs if it wants groups in ChurchSuite |
| Full group and membership sync | ChurchSuite stays complete | Not possible through the API today |

## Consequences

- **Good:** a clear boundary: ChurchSuite owns the person record, VineMe owns groups and the journey.
- **Trade-off:** ChurchSuite's group pages won't show VineMe groups. This is one reason for the church website embed ([ADR-0009](./0009-church-website-embed-for-group-discovery.md)).
- **Note:** the contact sync is still behind a temporary rollout gate (internal `@vineme.app` accounts only). It isn't live for churches yet.
- **Follow-up:** `trigger_sync_churchsuite_contact` currently fires whenever `users.church_id` is set, which includes referred people. It must only fire for people who signed up themselves, before the rollout gate is lifted (see ADR-0010). Tracked in #459.
- **Open question:** whether the CSV export needs extending for church office records. See [features/churchsuite](../features/churchsuite/README.md#open-questions).
