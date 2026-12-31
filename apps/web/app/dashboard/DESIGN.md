# Dashboard design guide

Scope: the church admin dashboard (`app/dashboard/**`) only. Colours, the
Allo font and dark mode are shared with the marketing pages (`/`, `/church`,
`/find`, `/legal/*`) and `/login` through `app/globals.css`; the layout and
component rules here are for the dashboard only.

## How the scope works

- `app/dashboard/layout.tsx` wraps every dashboard route in `.admin-theme`.
- `AdminThemeScope` mirrors the theme classes onto `<body>` while on
  `/dashboard`, so portaled coss UI (Sheet, Select, Menu, ...) is themed too.
- `AdminGate` (client) does the Supabase church-admin check once for the
  whole area and renders `DashboardNav` plus the page. Pages do not repeat it.
- The marketing `Navbar` returns `null` on `/dashboard*`; the dashboard has
  its own nav.
- `.admin-theme` lives in `app/globals.css`. It only sets `--radius` and the
  default border colour; the coss ui colour tokens are global.
- New dashboard routes go under `app/dashboard/` so they inherit the layout,
  the access check and the nav. Add the tab to `navItems` in
  `components/dashboard/DashboardNav.tsx`.

## Pages

| Route | Purpose |
|---|---|
| `/dashboard` | Overview (home): the church and service as a plain heading, then four linked cards, most urgent first: Needs help, Pending requests (with how many need attention), Groups at capacity and Total members. Each opens the page that explains it, filtered where it can be. Below them, "This week so far" counts new requests, requests resolved and new sign-ups since Monday, and says whether more or fewer people are waiting. Then the "Pending requests by group" chart, which switches between Stage (stage colours, sorted by total) and Follow-up (needs attention, on track, needs first contact; groups with the most needing attention first). Rows slide to their new places when the view changes, except under reduced motion. The table icon shows the same numbers. Last, "Most open requests" lists five people; a row opens `MemberSheet` |
| `/dashboard/follow-ups` | People waiting on a follow-up. A "View guide" button to the right of the heading opens the "How this works" popover (`FollowUpGuide`): pending requests, the four stages, the follow-up states with each stage's time limit, closing a request and what restarts the clock. Below, the total pending (it matches Overview), in its own grey tray, joined by a pinched neck (`TrayNeck`, like two droplets meeting) to the tray holding Needs attention, On track and Needs first contact, which add up to it. The trays and neck use the solid `--tray` grey, so the 1px overlaps don't show. Side by side, the neck's ends run the full straight edge of the trays, meeting their rounded corners; when they stack it turns to join them top to bottom and stays 48px wide. then Attended, not yet added on its own. Requests are grouped by leader (default) or stage, picked with a "Group by" `Tabs` switch (the same as Stage / Follow-up on Overview), in dark accordion bars, each with its follow-up states as dot counts (`FollowUpCounts`) and its total in a white circle. Leader and stage bars are the same height. Stage bars and headings start with a stage dot. Cards always sit under a stage heading, so they don't repeat the stage; each has a plain phrase from `getCardWording` ("No contact in 5 days", "Updated 3 days ago"), counted in UK days, coloured by follow-up state and led by its follow-up state dot (`FollowUpStateDot`), the same dots as the bars; cards never show due dates. View and Add to group are icon buttons. The drawer (`FollowUpSheet`) has the person's Call and WhatsApp buttons (`ContactActions`) in its top row, a `ContactBlock` for the group's leaders, the stage ticks, the full history and archive reasons from `lib/dashboard/archive-reasons.ts` |
| `/dashboard/groups` | Compact group cards, sorted by `compareByAttention`: most needing attention, then most pending. The leader view on Follow-ups uses the same order. The photo carries the follow-up states as dot counts (`FollowUpCounts` with `onLight`) and stays clear when nobody is waiting. Each card names every leader with their photo. Map is the default: two columns of cards beside a MapLibre map (OpenFreeMap tiles) that fills the screen under the nav and stays put while the cards scroll. Cards shows the grid only. On tablets and phones the map sits above the cards at about a third of the screen height, so the first cards show without scrolling. A pin opens the same `GroupSheet`. Pins use `location.coordinates`. In the drawer, pending requests come first, each with its follow-up state dot (`FollowUpStateDot`) after the name, so it's clear which need attention; a request opens its follow-up drawer, and a member opens `MemberSheet`. The footer's "View insights" opens Insights for that group |
| `/dashboard/members` | Top cards: All members, then Connected, Not yet connected, Archived and No requests together in one tray because they add up to it, then Needs help and New in 30 days on their own (they overlap). Each card filters the table and sets `?filter=` (`connected`, `not-yet-connected`, `archived`, `no-requests`, `needs-help`, `new`) so other pages can link to it. Table columns: Signed up (full date), Name, Role (Admin, Leader, Newcomer, Existing member, with matching filters), Groups (how many they're in now), Pending requests (a count) and Furthest stage (`FurthestStageBadge`, with a Needs help tag). The table doesn't say who needs attention, because most rows would; that's on Follow-ups. View is a `row` size `IconAction`. Sorts include Most open requests. Rows (and Overview's "Most open requests") open `MemberSheet`: the shared contact block, pending requests from `dashboard_requests` with a stage badge and the Follow-ups card wording (each opens the follow-up drawer), the groups they're in, left and archived requests with date and reason, a note when some requests are in another service, and a notes history (all notes and stage changes, newest first, labelled by group, via the shared `HistoryEntry`). Notes about the person wait for DEV-12 |
| `/dashboard/insights` | Headed "How are people getting connected at [church name]?". Page-wide filters (Everyone or Newcomers, dates, and week, month or quarter) sit above four underline tabs (Activity, Results, Groups, Team), and all of them live in the URL (`?tab=results&who=newcomers&range=6m&by=week`). The old `/dashboard/reports` address redirects here. Each panel's heading is a plain question, with a line saying who and when it counts. Charts are Recharts, church-scoped, and only where the views have the data. Activity: people by the date they signed up and requests by the date they were made. Results: the connected rate, the plugged-in rate, the connection bar and archive reasons. Team: the three followed up in time measures from Q1 2026, with a "How are these counted?" popover. The intro is one line; a "Reading this tab" section at the top of the popover shows each measure's line colour and the hollow "in progress" point as small chart samples, and explains the "last year" figure and why the tab starts in January 2026. Groups: a sortable scorecard (`?group=<id>` shows one group, linked from the group drawer's "View insights"), with a bar chart per measure. Headings are short, with any qualifier on a smaller second line ("Reached out" over "within 6 days"), so the table needs less room before it scrolls. A "Whole church" row sits at the top whatever the sort. Each measure cell shows the percentage with "11 of 18" on a smaller line. No ranks or graded shading: only cells worth a look are tinted, red (`--destructive` at 8%) for any requests needing attention and amber (`--warning` at 10%) for a measure below church average, each with a dot and the reason in a tooltip and for screen readers. The table uses the same `CardFrame` + `Table variant="card"` layout as Overview's "Most open requests": the header has the title ("How each group compares with the whole church"), the number of groups and the two tints as a `Legend` on the left, and a "Chart" toggle (Reached out, Spoken to, Attended) on the right (under the title on a phone), the same `ChartToggle` as every chart. One bar chart (a `ChartBarRow` per group, with the rate and "9 of 10" on one line over a full-width bar) is always on show under the table, Reached out to start with. Groups with fewer than 5 requests keep a solid bar and say "Fewer than 5 requests, so read with care" under it; picking another measure switches it and scrolls it into view. Column headings only sort. The intro is one line (what the tab is for, and which requests it counts); how to read the table (the Whole church row, the tints, "as of today", small groups) is in a "Reading this table" section at the top of the "How are these counted?" popover, with a small sample cell beside the Whole church row and each tint. The counting table below it (Hit, Miss, Not known yet) stays uncoloured, because red and green only mean needs attention and on track |
| `/dashboard/settings` | Integrations, starting with the ChurchSuite link form |

Live data comes from `lib/dashboard/queries.ts` (one fetch function per page, run through `useDashboardQuery`); shared components in
`components/dashboard/`.

## Navigation

- Sticky top bar: logo, tabs (icon + label for Overview (Home), Follow-ups, Groups, Members, Insights, Settings),
  avatar on the right. Active tab has a `border-b-2` underline and
  `aria-current="page"`. Tabs scroll horizontally on small screens.
- Page background is `bg-muted` (light grey) so white coss cards stand out.

## Contact block

- `components/dashboard/ContactBlock.tsx` is the one contact block, used by the follow-up and member drawers. It has a heading and one card per person: avatar, name, the number formatted by `formatPhone` (+44 7700 900123), and Call and WhatsApp icon buttons. Numbers are looked up with `get_user_contact_admin` only when a drawer opens. Email comes with DATA-4. The follow-up drawer doesn't show numbers, only the buttons: it passes `showNumbers={false}` for the leaders, and puts `ContactActions` beside the person's name instead of repeating them in a card. With no number, it says so in place of the buttons.

## Stages, states and icon buttons

Use these shared pieces instead of drawing your own. The colour rules are in the root `DESIGN.md`, under "Showing a stage outside a chart".

- `StageBadge` and `StageDot`: a stage as a white badge with a coloured dot, or the dot alone beside a heading. `FurthestStageBadge` is the same badge for how far a person has got, including Connected, Archived and No requests. Pass `onDark` on dark bars.
- `FollowUpCounts` with `getFollowUpCounts`: "3 need attention", "1 on track", "1 needs first contact", each with a dot. States with nobody in them are left out. Pass `onLight` on white.
- `IconAction`: an outlined icon button with a tooltip and a screen reader label. Use it for actions that repeat on every card (40px) or table row (32px, `size="row"`), so pink stays for the one main action on a screen.
- `FollowUpStepper`: where one request has got to. Four segments, one per stage (Not contacted, Reached out, Spoken to, Attended), pink up to the current stage, which is also named in words. It isn't on a page yet.
- `HistoryEntry`: one line of a request's history. Circles are stages and results in their chart colours. Anything else, such as a note, gets a blue diamond.

## Sheet editor pattern

- Use coss `Sheet` (`side="right"`) for editing a record from a list, not a
  fixed side panel. Header = avatar, name, context; `SheetPanel` = scrolling
  form; `SheetFooter` = primary action and destructive action.
- Keep the selected id in state after closing so the exit animation does not
  flash empty content. Key the editor by record id to reset local state.

## Component library: coss ui

- Docs: <https://coss.com/ui/docs>. LLM-friendly index: <https://coss.com/ui/llms.txt>.
- Built on Base UI (`@base-ui/react`) and Tailwind v4. Not an npm package;
  components are copied into `components/ui/` and owned by us.
- Add a component with the shadcn CLI (registry `@coss` is set in
  `components.json`):

  ```bash
  npx shadcn@latest add @coss/dialog
  ```

  Review the diff afterwards. The CLI can append theme variables to
  `app/globals.css` (`:root` and a `.dark` block). Revert those and add any
  new tokens under `.admin-theme` so the marketing pages stay untouched.
- Installed today: `accordion`, `button`, `input`, `field`, `label`, `form`,
  `spinner`, `card`, `table`, `badge`, `avatar`, `sheet`, `checkbox`,
  `select`, `textarea`, `scroll-area`, `progress`, `popover`, `tooltip`,
  `menu`, `tabs`, plus our own `alert`, `switch`, `search-input`,
  `phone-input`, `country-code-picker` and `otp-input` (#606).
- The website and `/login` use the same components. Everything they need is
  in `:root`, so they work outside `.admin-theme`. Popups render outside it too,
  so give a bare `border` an explicit colour (`border-border`).
- Use `Field` + `FieldLabel` + `Input` for form controls. Do not pass `id` /
  `htmlFor`; Base UI links the label and control automatically. Labels are
  600. For something the person can still go ahead with, pass `warning` to the
  `Input` and add a `FieldWarning` under it (amber border and triangle);
  `FieldError` stays for things that stop them.
- Input text is 16/24 on phones and touch screens and 14/20 on desktop, so
  phones don't zoom in when a field gets focus.
- Messages in a page: always `Alert` (`error`, `warning`, `info` or `success`)
  with `AlertTitle`, `AlertDescription` and, if there is something to do,
  `AlertAction`. Never style a message by hand.
- Search: always `SearchInput`, the pill with a search icon and a clear button
  (Groups and Members).
- Phone numbers: `PhoneInput`, with the country code picker inside the field
  (Popular first, then all countries; "Scotland" or "44" both find +44). Join
  the two with `toInternationalNumber` (`lib/auth/phone-number.ts`). Codes:
  `OtpInput`, six 44px square boxes 8px apart (digits in Allo 24/30), that
  take a pasted or autofilled code. Pass `invalid` after a wrong code (red
  borders, with "That code didn't work. Check it and try again." under the
  boxes) and `disabled` while it's being checked. On `/login` the boxes are
  centred in the card.
- `Switch` for on/off settings: brand pink when on.
- `Button` is a pill (fully round) with a 600 label, in every variant and size.
- `Button` renders `type="button"` by default. Set `type="submit"` explicitly
  on submit buttons.
- Panels: `Card` (+ `CardHeader`, `CardTitle`, `CardDescription`, `CardPanel`,
  `CardFooter`). Tables and lists: `CardFrame` + `CardFrameHeader` wrapping
  `Table variant="card"`.
- Badges: always coss `Badge`, `size="lg"` in tables. Status uses `success`
  (connected), `warning` (pending), `info` (waiting); roles use `secondary`.
  Always keep the text label.
- People: `PersonAvatar` (coss `Avatar` with initials as the fallback). Always pass
  `personId` (the person's `users.id`): it picks one of the six avatar colours with
  `avatarColor` from `@vineme/shared`, the same hash the mobile app uses, so a
  person keeps one colour everywhere. Never pick it from a name. In drawers and on the
  profile page pass `enlargeable`: tapping a photo grows it out of the avatar into a centred card with the person's name
  and a close button, while the card fades in around it. The close button, Escape or a click outside
  shrinks it back; under reduced motion it fades. Initials never enlarge. In the group drawer
  the photo sits outside the row's button so it can enlarge on its own.
- Prefer `Button` `loading` over hand-rolled spinners when a button is
  waiting on a request.

## Colour

Colours come from the `--vm-*` tokens in the root `DESIGN.md`, defined in
`app/globals.css` for the whole web app. The semantic variables below point at
the light tokens and switch to the `--vm-dark-*` tokens when `<html>` has the
`dark` class (set from the system setting by the root layout).

| Token | Points at | Use |
|---|---|---|
| `--background`, `--foreground` | `--vm-color-background`, `--vm-color-foreground` | Page and body text |
| `--card`, `--popover` (+ `-foreground`) | `--vm-color-card`, `--vm-color-popover` | Cards, sheets, menus |
| `--primary` (+ `-foreground`) | `--vm-color-primary` (`#FF0083`) | coss `Button` default, `bg-primary` |
| `--primary-tint` (+ `-foreground`) | `--vm-color-primary-tint` | Selected rows and pink badges |
| `--ring` | `--vm-color-ring` | Focus ring on coss inputs and buttons |
| `--input` | `--vm-color-input` | Input borders |
| `--muted-foreground` | `--vm-color-muted-foreground` | Helper text, descriptions |
| `--tray` | `--muted` mixed onto the background as one solid colour | Grey shapes that join or overlap (the Follow-ups totals trays and neck) |
| `--destructive`, `--success`, `--warning`, `--info` (+ `-foreground`, `-tint`) | the status tokens | Errors, status badges, alerts |
| `--chart-stage-1` to `--chart-stage-4` | `--vm-color-chart-stage-*` | Stages, in order: Not contacted, Reached out, Spoken to, Attended |
| `--chart-stage-1-on-dark` | `--vm-dark-color-chart-stage-1` (Blush) | Not contacted on a dark row or card, in both modes |
| `--chart-left` | Raspberry | Joined a group, then left it |
| `--chart-archived`, `--chart-no-requests` | Mauve grey, Thistle | Archived and no requests, in every chart |
| `--chart-needs-attention`, `--chart-on-track`, `--chart-needs-first-contact` | red, emerald, grey lilac | Follow-up state |
| `--chart-shade-1` to `--chart-shade-4` | four pink steps (plum pinks in dark mode) | Table cells shaded by share of the column's top value. Not used since #441 took the graded shading off the Groups scorecard |
| `--stage-bar-open` | `--vm-color-stage-bar-open` | An open stage bar on Follow-ups |
| `--avatar-1` to `--avatar-6` (+ `-foreground`) | `--vm-color-avatar-*` | Avatars without a photo, picked by `avatarColor(personId)` |
| `--brand-pink`, `--brand-dark`, `--brand-beige` | the brand tokens | Older names. Pink and Deep Faith stay fixed in both modes; beige becomes the dark sidebar step |

Rules:

- Use the semantic utilities (`bg-background`, `bg-card`, `text-foreground`,
  `text-muted-foreground`, `border-input`, `bg-primary`) for surfaces and text,
  so both modes work. `bg-brand-dark` is only for surfaces meant to stay dark
  in both modes (the Follow-ups accordion bars).
- Do not hard-code hex values. Change a colour in the root `DESIGN.md` and
  `app/globals.css`, never in a component.
- `.admin-theme *` sets the default border colour to `--border` (coss expects
  this; Tailwind's default is `currentColor`). Keep it in `@layer base`.
- Dark mode is supported and follows the system setting. Check every change
  in both modes. The `dark:` variants in coss files now apply.
- Charts use the chart tokens only (values and rules in the root `DESIGN.md`, "Chart colours"). Stages use `--chart-stage-1` to `--chart-stage-4`, archived uses `--chart-archived`, and a single-measure series uses `--chart-stage-4` (never green, and never `--primary`, which is for things people can act on). Red and green in a chart only ever mean needs attention and on track. Status badges still use emerald, amber and blue.

### Charts

Every chart is built from the shared parts in `components/dashboard/insights/charts.tsx`, so charts look and behave the same on Overview and Insights. Don't draw your own.

- `ChartCard`: the card, with the title and description. Its `action` (the toggles) sits to the right of the title on wider screens and wraps under the description on a phone.
- `ChartToggle`: a chart's switch, such as Stage / Follow-up, chart / table or Reached out / Spoken to / Attended. The same white-on-grey `Tabs` as "Group by" on Follow-ups (not pink, and not a pill), 44px tall and full width on a phone.
- `Legend`: one legend for every chart, with an optional count after each label ("33 · 21%").
- `ChartBarRow` (in a `ChartBarList`): one row of a horizontal bar chart. The name, the value in bold and an optional muted count sit on one line, over a full-width 14px bar, so the bar keeps its room on a phone. One colour on a muted track for rates, or stacked series with 2px gaps. Give it `details` and the row becomes a button that opens its numbers in place, under the row; one row is open at a time. Used by Pending requests by group, the Groups measure chart and the Results reason and wait bars.
- `ChartTip` is the hover tooltip on a desktop. `ChartTipPanel` shows a tapped bar's or point's numbers in place, under the row or the chart, in 14px text; never a tooltip under a finger.
- `ChartState`: what a chart shows with nothing to draw. Empty is a short heading and one sentence in full-strength text ("Nobody is waiting"); loading is still grey bar shapes; an error is an error `Alert`, as for the dashboard's other load errors.
- `StackedPeriodChart` (Activity): a tap or click anywhere in the chart picks the nearest week, month or quarter (`usePickColumn`), puts a soft band behind it and shows its numbers under the chart; tapping it again closes them. On a phone month labels are short ("Sep"), the hover tooltip is off, and a bar too thin for its total doesn't print one. Stacked colours have 2px gaps.
- Team line chart: the same tap-to-pick, with a dashed line at the picked point. Lines don't animate, because Recharts would redraw them from the start on every tap. On a phone the three measures share one card, the table becomes a block per period, and "How are these counted?" opens as a bottom sheet instead of a popover.
- Bars don't animate under reduced motion (`useReducedMotion`), and no chart makes the page scroll sideways at 390px.

## Typography

- **Font:** Allo, the same as the website, loaded once in the root layout
  (`app/layout.tsx`) as `--font-allo` from `app/fonts/allo/`. Weights 100-900,
  with the `ss03` open figures on (see the root `DESIGN.md`, "Typography").
- **Headings:** use the existing `font-heading` class. It resolves to Allo
  everywhere.
- **Weights:** follow the weight ladder in the root `DESIGN.md`: 400 read,
  500 meta, 600 labels and buttons, 700 sections, 800 page titles.
- **Sizes:** coss components size themselves (`text-base` on touch,
  `sm:text-sm` on desktop). For page headings use `text-3xl`-`text-5xl`;
  section headings `text-2xl`-`text-3xl`; small uppercase labels use
  `text-sm uppercase tracking-[0.18em]`.
- Never import another font in the dashboard. Add weights or families in
  `layout.tsx` only if the design genuinely needs them.

## Labels

- Every status, stage, follow-up state and measure label comes from
  `lib/dashboard/terms.ts`, which matches `docs/dashboard/glossary.md`. Never
  type one into a component: import it, so a term is renamed in one place.

## Layout and shape

- Page container: wrap every page in `DashboardPage`
  (`components/dashboard/DashboardPage.tsx`), never a hand-written section. It
  sets the spacing (`px-5 py-6 sm:px-6 lg:py-8`) and width (`max-w-6xl`),
  the same on every page, the Groups map included. The dashboard header uses the same `dashboardGutter` and `dashboardMaxWidth`
  exported from that file, so its logo and avatar line up with the page edges.
  Change them there, never in one place only.
  Narrow pages (Settings, Profile) are centred: a `mx-auto max-w-*` wrapper
  inside it.
- Cards: use coss `Card` / `CardFrame` (rounded-2xl, subtle border and
  shadow).
- Controls follow coss defaults (`rounded-lg` fields, pill buttons, 32-40px height). Use
  `size="xl"` for primary page-level buttons and `className="w-full"` for
  full-width form actions.
- Grids: `gap-5` for stat tiles, `gap-8` between major panels; stack on
  mobile, two columns from `lg`.
- Tables: coss `Table variant="card"` inside `CardFrame`. Set a `min-w` on
  wide tables; the frame scrolls horizontally on small screens.

### Nested radii (concentric corners)

Outer radius = inner radius + padding. When an image or panel sits inside a
rounded card, never reuse the card's radius on it. Inset it by a fixed padding
and subtract that padding (plus the 1px border) from the card radius.

- Card is `rounded-2xl` (16px), image inset is `p-2` (8px), so the image
  radius is 16 - 8 - 1 = 7px.
- `GroupImage` applies it as `rounded-[calc(var(--outer-radius,var(--radius-2xl))-var(--inset,0.5rem)-1px)]`, so it reads `--outer-radius` (default `--radius-2xl`) and `--inset` (default `0.5rem`). Override them with `[--inset:...]` / `[--outer-radius:...]` if the parent differs.
- If the inset is as large as the card radius (for example `p-6` on a 16px
  card), the inner corner is square or free to choose; do not copy the outer
  radius.
- The group sheet still insets its photo this way. On the group cards the photo meets the card edges, with only the top corners rounded to the card. The follow-up counts sit on that photo, top left.

## Content tone

- Plain, warm, pastoral. Short sentences. No jargon ("Link to ChurchSuite",
  not "Configure integration").
- Sentence case for buttons and headings.
- Empty and error states say what happened and what to do next.

## Accessibility

- Avoid widows (one word alone on a paragraph's last line). On Insights, `Scope`, chart card
  descriptions and the "How are these counted?" popover use `text-pretty`, and `describeRange` joins
  each date with non-breaking spaces so a year never sits alone on a line.
- Every input has a visible `FieldLabel`.
- Keep the coss focus ring (`--ring`); do not remove outlines.
- Status is never colour-only; pair badge colour with text.
- Interactive targets stay at least 44px on touch (coss handles this for its
  buttons via `pointer-coarse`).

## Do and don't

- Do add new admin UI by composing `components/ui/*`.
- Do keep new coss components in `components/ui/` and run lint and build.
- Don't add `:root` colour or font overrides for dashboard needs.
- Don't add a second heading font.

## Open items

- The church icon beside the avatar (`components/dashboard/ChurchSwitcher.tsx`)
  opens the church switcher; the avatar links to `/dashboard/profile`. A church
  admin belongs to one church (`users.church_id`), so the switcher lists one
  church; it lists every church only for a `superadmin`, and RLS does not yet
  return other churches' data to them. Linking admins to several churches needs
  a join table and policies.
- The profile page mirrors the mobile app's profile screen: initials avatar,
  name, editable bio (writes `users.bio` for your own row), church, service,
  member since, a link to Settings, and Sign out. Left out on purpose: Friends
  and "Open admin dashboard" (mobile-only), avatar upload, and Delete Account
  (destructive; needs its own confirmation flow).
- Installing a coss component with the CLI appends theme variables to
  `app/globals.css` (it added `--destructive-foreground` and a `.dark` block for
  `menu`). Revert those; the dashboard theme already defines the tokens.
- Overview, follow-ups, groups and members read live Supabase data. Changes in
  the follow-up Sheet editor (steps, notes, add to group, archive) are local
  state only and are not saved. Saving needs server-side functions that check
  the church (see `docs/supabase/security-findings.md` on the auth-journey
  branch).
- Follow-up steps map to `group_memberships.journey_status`: 1 reached out,
  2 spoken to, 3 attended group. Step dates come from
  `journey_status_change` notes; the overdue window is
  `FOLLOW_UP_SLA` in `lib/dashboard/queries.ts`: reach out within 6 days of the
  request; follow up a reach out within 10 days; follow up a "spoken to" within
  14 days; attend a group within 30 days of the request (the final deadline
  whatever the stage). Stage dates come from `journey_status_change` notes; if a
  stage was never logged the count falls back to the request date.
- Groups have an `at_capacity` flag but no capacity number, so the groups page
  shows member counts, not "n of N places". Group details such as pet friendly
  or accessible aren't stored, so cards don't show them (DEV-8).
- Email addresses, referral notes and "From your email" are not available to the
  app (the `referrals` table has no read policy), so they are not shown.
- The ChurchSuite form does not submit.
