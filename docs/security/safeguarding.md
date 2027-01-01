# Safeguarding

> **Summary.** Who can see whom in VineMe, and the safeguarding questions still open. Churches will ask these as adoption grows, so answers here should point to the code that enforces them.

Last verified against code: 2026-12-20

## What the system does today

| Question | Today | Where |
| --- | --- | --- |
| Can someone move themselves to another church? | No, not once they've finished onboarding. Church admins and superadmins can't at any point. Only the VineMe team can move someone. | `guard_users_protected_columns` (latest in `20270101170000_lock_church_and_service_after_onboarding.sql`) |
| Who sees a requester's contact details? | Active leaders of an **approved** group (`groups.status = 'approved'`), as soon as the request is sent. Join requests are restricted to approved groups, and the app warns first. | [ADR-0006](../decisions/0006-join-requests-share-contact-details-by-notice.md), `GroupDetail.tsx`, `get_user_contact_admin`, `can_view_user` |
| Who can see someone's profile? | `can_view_user()` decides. You can see yourself; people in your church; church admins; accepted friends, and anyone who has sent you a friend request that is still pending; active leaders of approved groups; anyone with a membership row in an approved group you're active in; the person who referred you, or whom you referred; hosts of public events; and, for Focus Festival, every tent host and car driver, plus anyone who applied to your tent or car. The last three don't need a shared church. Superadmins see everyone. A friend request can only be sent to someone you can already see. | `can_view_user` (latest in `20261218131300_guard_group_memberships_and_approved_groups.sql`), [ADR-0028](../decisions/0028-profile-visibility-rules.md) |
| Who sees members' contact details otherwise? | Church admins (authorised against the service-role-managed `public.church_admins` table) and active leaders of an approved group the member belongs to, through `get_user_contact_admin` | [backend.md](../architecture/backend.md#access-control), [ADR-0026](../decisions/0026-church-admins-tenant-scope-table.md) |
| Are requests vetted before reaching leaders? | No. Requests go straight to leaders. | [groups & join requests](../features/groups-and-join-requests/README.md#not-built-yet) |
| Vulnerable people | `users.is_vulnerable`, from the ChurchSuite tag, synced daily | [ADR-0005](../decisions/0005-churchsuite-source-of-truth-for-vulnerable-flag.md) |
| Under-18s | No age or date of birth is stored, so the app can't check age. | `users` table |
| Log of who viewed or changed records | Stage changes and notes are recorded in `group_membership_notes`. Each one records who made it and, since `20270101200000_save_follow_ups_and_clergy_notes.sql`, whether they acted as the group's leader or as a church admin. Views are not logged. | `group_membership_notes.created_by_user_id`, `acted_as` |
| Who sees clergy's notes about a request? | The group's active leaders, and church admins for the group's service. Not other members, other groups' leaders, other churches or the person themselves. The note box says leaders can see it. Nobody is notified. Clergy should keep safeguarding concerns out of these notes, because leaders can read them. | RLS on `group_membership_notes`, `supabase/tests/follow_up_actions.test.sql`, [#415](https://github.com/VineMe-App/vineme2.0/issues/415) |
| Who can change a join request? | The group's leaders, in the app, and church admins for groups in their own church, in the app or the dashboard. | `is_church_admin_for_group`, [backend.md](../architecture/backend.md#access-control) |
| In-app messaging | None. Groups link out to WhatsApp (`groups.whatsapp_link`), where the church has no oversight. | [product/vineme-vs-jovo.md](../product/vineme-vs-jovo.md#safeguarding-compared) |

## Checks to do

- [ ] Decide who may see a requester's contact details, and when: only the leader? Only after accepting?
- [ ] Optional central vetting before requests reach leaders (some churches, especially smaller ones, have asked for this).
- [ ] Decide how under-18s are handled: an age check, or not allowed.
- [ ] A log of who viewed or changed personal records.
- [ ] Ask the IT and safeguarding leads at the large churches we work with for their checklists.
