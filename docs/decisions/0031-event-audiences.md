# ADR-0031: Separate event discovery from attendance

- **Status:** Proposed
- **Date:** 2026-12-22
- **Deciders:** _TODO: confirm_
- **Scope:** web, mobile, db
- **Related:** [Events](../features/events/README.md), [ADR-0004](./0004-rls-and-security-invoker-views.md), [ADR-0027](./0027-posthog-product-analytics.md)

## Context

A church may invite the public to a concert and restrict a small gathering to one group. Attendance can reveal religious beliefs. A shareable listing needs different access rules from an order or an attendee list.

## Decision

Start with a church calendar and shared invitations. Default new drafts to a church-only audience. Only administrators of the hosting church can view an unpublished draft.

| Published audience | How to reach the listing | Who can book |
| --- | --- | --- |
| Public | Church calendar or shared link | Anyone eligible, including guests |
| Link only | Unguessable link, excluded from lists, search and sitemaps | Anyone eligible with the link, even if forwarded |
| Church only | Church calendar or authorised link | Signed-in members of the hosting church |
| Group only | Eligible members’ calendar or authorised link | Current members of the selected group in that church |

Check permissions for reads, link previews, media and checkout. Recheck membership when booking. Use row-level security and security-invoker views. Avoid shared caches for restricted responses. Expose only safe invitation fields. Never include private order links, church names, event details or attendee information in analytics or error reports.

## Options considered

A public directory across churches needs enough listings to be useful. A single public flag cannot distinguish a forwarded invitation from membership-based access. Start with the four audience choices above.

## Consequences

Friends cannot see one another’s bookings. Limit attendance records to the buyer’s own order and authorised church staff. A door scan returns the result for one admission. Test direct links, revoked membership, private images and previews with an unrelated account and a signed-out browser. Defer social visibility pending a separate privacy review.
