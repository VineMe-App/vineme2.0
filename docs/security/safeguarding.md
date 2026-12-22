# Safeguarding

> **Summary.** Who can see whom in VineMe, and the safeguarding questions still open. Churches will ask these as adoption grows, so answers here should point to the code that enforces them.

Last verified against code: 2026-12-20

## What the system does today

| Question | Today | Where |
| --- | --- | --- |
| Who sees a requester's contact details? | Active leaders of an **approved** group (`groups.status = 'approved'`), as soon as the request is sent. Join requests are restricted to approved groups, and the app warns first. | [ADR-0006](../decisions/0006-join-requests-share-contact-details-by-notice.md), `GroupDetail.tsx`, `get_user_contact_admin`, `can_view_user` |
| Who can see someone's profile? | `can_view_user()` decides. You can see yourself; people in your church; church admins; accepted friends, and anyone who has sent you a friend request that is still pending; active leaders of approved groups; anyone with a membership row in an approved group you're active in; the person who referred you, or whom you referred; hosts of public events; and, for Focus Festival, every tent host and car driver, plus anyone who applied to your tent or car. The last three don't need a shared church. Superadmins see everyone. A friend request can only be sent to someone you can already see. | `can_view_user` (latest in `20261218131300_guard_group_memberships_and_approved_groups.sql`), [ADR-0028](../decisions/0028-profile-visibility-rules.md) |
| Who sees members' contact details otherwise? | Church admins (same church) and active leaders of an approved group the member belongs to, through `get_user_contact_admin` | [backend.md](../architecture/backend.md#access-control) |
| Are requests vetted before reaching leaders? | No. Requests go straight to leaders. | [groups & join requests](../features/groups-and-join-requests/README.md#not-built-yet) |
| Who can see tickets? | The connected mobile preview displays each account’s own codes. The buyer confirms they are 18 or older when booking. Age is self-declared. No child information is collected. Door checks, safeguarding review and recovery procedures are pending. | [Free reservations](../architecture/backend.md#free-reservations-events-branch) |
| Who can publish an event? | On the Events branch only the hosting church’s administrators can publish. Church only is the default. Anyone with a public link can read the venue. Leave personal contact details and private addresses out of public listings. The host is responsible for safeguarding. | [Event access](../architecture/backend.md#free-event-invitations-events-branch) |
| Vulnerable people | `users.is_vulnerable`, from the ChurchSuite tag, synced daily | [ADR-0005](../decisions/0005-churchsuite-source-of-truth-for-vulnerable-flag.md) |
| Under-18s | No age or date of birth is stored, so the app can't check age. | `users` table |
| Log of who viewed or changed records | Stage changes and notes are recorded in `group_membership_notes`. Views are not logged, and notes don't yet record the author's role (dashboard issue DEV-7). | |
| In-app messaging | None. Groups link out to WhatsApp (`groups.whatsapp_link`), where the church has no oversight. | [product/vineme-vs-jovo.md](../product/vineme-vs-jovo.md#safeguarding-compared) |

## Checks to do

- [ ] Decide who may see a requester's contact details, and when: only the leader? Only after accepting?
- [ ] Optional central vetting before requests reach leaders (some churches, especially smaller ones, have asked for this).
- [ ] Decide how under-18s are handled: an age check, or not allowed.
- [ ] A log of who viewed or changed personal records.
- [ ] Ask the IT and safeguarding leads at the large churches we work with for their checklists.
