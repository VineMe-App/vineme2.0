# ADR-0028: Decide who can see a profile in one database function

- **Status:** Proposed
- **Date:** 2026-12-20
- **Deciders:** _TODO: confirm_
- **Scope:** db
- **Related:** [#491](https://github.com/VineMe-App/vineme2.0/pull/491), [#534](https://github.com/VineMe-App/vineme2.0/pull/534), [#507](https://github.com/VineMe-App/vineme2.0/issues/507), [safeguarding.md](../security/safeguarding.md), [ADR-0004](./0004-rls-and-security-invoker-views.md)

## Context

Profile rows in `public.users` are read straight from the apps through PostgREST, so RLS decides who can see whom. The policy uses `public.can_view_user(target_user_id)`. Before December 2026 that function gave visibility for any friendship row in either direction, whatever its status. Anyone could insert a friend request to any user ID. So by sending a request, a user could make a stranger in another church visible to them. The same was true of groups that hadn't been approved yet.

PR #491 (migration `20261212120000_restrict_friendship_updates_and_visibility.sql`) and PR #534 (`20261218131300_guard_group_memberships_and_approved_groups.sql`) closed this. These PRs changed who can see whom without an ADR. This ADR records the rules as they stand.

## Decision

We will keep every "can this person see that profile?" rule in `public.can_view_user()`, a `SECURITY DEFINER` function with a fixed `search_path`. A signed-in user can see a profile when any of these is true:

- it is their own profile
- they are a superadmin
- they are in the same church
- the person is a church admin (onboarding shows a service's admins before a church is chosen)
- they are accepted friends (either direction), or the person has sent them a friend request that is still pending
- the person is an active leader or admin of an approved group
- the person has a membership row in an approved group where the caller is an active member (fellow members, and requesters as seen by that group's leaders)
- one of them referred the other
- the person hosts a public event
- Focus Festival: the person hosts a tent or drives a car, or has applied to the caller's tent or car

The last two rules don't need a shared church, so they let people see profiles across churches.

A friend request can only be sent to someone the sender can already see (`friendships` INSERT policy). Only the recipient can accept or reject it. A trigger stops clients changing `user_id`, `friend_id` or `created_at`, or moving a request out of `accepted`.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| One function, rules as above (chosen) | One place to read and test. Policies stay short. Closes cross-church lookups by user ID | Each new kind of relationship needs a change to this function, with a pgTAP test |
| Rules written into each table's policies | No shared function | Rules drift apart between tables, and are hard to audit |
| Keep the old rule (any friendship row) | Nothing to change | Anyone could see a stranger's profile by sending them a request |

## Consequences

- **Good:** Who can see a profile is decided in one function, and pgTAP tests cover it. Unapproved groups no longer expose their members.
- **Bad / trade-offs:** The function runs for every row a policy checks. Dashboard views must use the fast helpers described in [backend.md](../architecture/backend.md#access-control) rather than call it per row.
- **Follow-ups:** Contact details are a separate rule (`get_user_contact_admin`, [ADR-0006](./0006-join-requests-share-contact-details-by-notice.md)). Any change to this list must also update [safeguarding.md](../security/safeguarding.md).
