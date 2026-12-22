---
name: "VineMe Design System"
description: "Warm, welcoming, and community-centered design system for VineMe, pairing Pure White and Warm Cream surfaces with Deep Faith typography, Joyful Flame accents, and friendly Allo type."
---

> **Source of truth.** This file is the source of truth for how VineMe looks
> and sounds, and the product designers (Dan and Esther) own it. It follows the open
> [DESIGN.md format](https://github.com/google-labs-code/design.md): YAML tokens
> plus prose. The first version (Overview to Components) was generated in
> Google Stitch in December 2026 as a starting point. Whatever tool the
> designer works in, changes land here (see "Changing the design").

## Overview

VineMe exists to make a big church feel small—helping Christians discover local connect groups, invite friends, and grow in faith side by side. The visual language bridges digital simplicity with genuine human warmth: airy **Pure White** canvases keep interfaces open and uncluttered, **Warm Cream** surfaces invite hospitality, **Deep Faith** grounds every headline and body line with crisp legibility, and **Joyful Flame** acts as an unmistakable beacon for community action.

## Colors

VineMe balances vibrant energy with grounded warmth. Exact brand colors (`joyful-flame`, `berry-rose`, `deep-faith`, `warm-cream`, `sacred-linen`, `pure-white`) are preserved verbatim. Accessible interactive fills (`primary` at `#BA005C` with `#FFFFFF` text) and soft tonal containers (`#FFECEF`) are derived from the Joyful Flame tonal spread so every interactive control clears WCAG AA contrast.

- **Joyful Flame (`#FF0083`):** Brand signature accent for focal graphics, active navigation indicators, icons, and community highlights. Not used in charts, so a chart never looks like something to tap (see "Chart colours").
- **Berry Rose (`#E82B7B`):** Secondary warm accent for softer tonal contrast and promotional highlights.
- **Deep Faith (`#2C2235`):** Primary ink color for light mode headlines and body copy, and the foundational hue for Dark Mode surfaces (`#19101F` canvas, `#221827`–`#372C3D` elevated cards and rails).
- **Warm Cream (`#FFFDF5`) / Sacred Linen (`#FFFBEE`):** Warm editorial callout backgrounds in light mode, primary high-contrast ink in Dark Mode, and reversed marks on dark surfaces.
- **Pure White (`#FFFFFF`):** Primary light-mode canvas background to keep interfaces airy, open, and uncluttered.

```yaml
colors:
  joyful-flame: "#FF0083"
  berry-rose: "#E82B7B"
  deep-faith: "#2C2235"
  warm-cream: "#FFFDF5"
  sacred-linen: "#FFFBEE"
  pure-white: "#FFFFFF"
  light:
    primary: "#BA005C"
    on-primary: "#FFFFFF"
    primary-container: "#FFECEF"
    on-primary-container: "#3F001B"
    secondary: "#FFD9E1"
    on-secondary: "#3F001B"
    secondary-container: "#FFECEF"
    on-secondary-container: "#3F001B"
    surface: "#FFFFFF"
    surface-dim: "#FFFDF5"
    surface-container-low: "#FFFDF5"
    surface-container: "#FBECFF"
    surface-container-high: "#EEDDF3"
    on-surface: "#2C2235"
    on-surface-variant: "#675A6D"
    outline: "#807286"
    outline-variant: "#EEDDF3"
    success: "#00BC7D"
    success-foreground: "#007A55"
    success-tint: "#EBFAF5"
    warning: "#FE9A00"
    warning-foreground: "#BB4D00"
    warning-tint: "#FFF7EB"
    info: "#2B7FFF"
    info-foreground: "#1447E6"
    info-tint: "#EEF5FF"
    error: "#FB2C36"
    error-foreground: "#C10007"
    error-tint: "#FFEEEF"
  dark:
    primary: "#FFB1C5"
    on-primary: "#65002F"
    primary-container: "#8F0045"
    on-primary-container: "#FFD9E1"
    secondary: "#FF84A9"
    on-secondary: "#3F001B"
    secondary-container: "#5C223B"
    on-secondary-container: "#FFD9E1"
    surface: "#19101F"
    surface-dim: "#140A19"
    surface-container-low: "#221827"
    surface-container: "#261C2C"
    surface-container-high: "#372C3D"
    on-surface: "#FFFDF5"
    on-surface-variant: "#D1C1D7"
    outline: "#9A8CA0"
    outline-variant: "#473B4E"
    success: "#00D492"
    success-foreground: "#5EE9B5"
    success-tint: "#253E44"
    warning: "#FFB900"
    warning-foreground: "#FFD230"
    warning-tint: "#4E3A2D"
    info: "#51A2FF"
    info-foreground: "#8EC5FF"
    info-tint: "#323655"
    error: "#FF6467"
    error-foreground: "#FFA2A2"
    error-tint: "#4E2D3D"
  chart:
    stage-1: "#41223D"
    stage-1-dark: "#FFE8EA"
    stage-2: "#A4519C"
    stage-3: "#D989D8"
    stage-4: "#FF75A3"
    left: "#B1105B"
    archived: "#8C6E89"
    no-requests: "#CDBCCE"
    needs-first-contact: "#A79FAD"
    shade-1: "#FFEAF1"
    shade-2: "#FFCBDC"
    shade-3: "#FFA4C2"
    shade-4: "#FF75A3"
    shade-1-dark: "#4C2E46"
    shade-2-dark: "#6B3B56"
    shade-3-dark: "#8B4767"
    shade-4-dark: "#AB5477"
```

### Status colours

Status colours mean status and nothing else. Each has a base (dots, icons,
bars), a `-foreground` for text, and a `-tint` for badge backgrounds. Dark mode
moves one step lighter so they stay visible on dark cards.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `success` (Emerald) | `#00BC7D` | `#00D492` | Connected, on track |
| `warning` (Amber) | `#FE9A00` | `#FFB900` | Pending |
| `info` (Blue) | `#2B7FFF` | `#51A2FF` | Waiting |
| `error` (Red) | `#FB2C36` | `#FF6467` | Errors, needs attention |

On the web these are `--success`, `--warning`, `--info` and `--destructive`
(Tailwind 500 and 700 in light mode, 400 and 300 in dark mode).

### Chart colours

Every chart uses the `chart` tokens and nothing else. Each one is the same in
light and dark mode, except `stage-1` and the table shades, which have `-dark`
values for dark cards and rows. Joyful Flame (`#FF0083`) stays the brand accent but is not a chart
colour: it marks things people can act on.

| Token | Name | Value | Used for |
|---|---|---|---|
| `stage-1` | Blackberry | `#41223D` | Still waiting, light mode: not contacted, not yet connected, pending |
| `stage-1-dark` | Blush | `#FFE8EA` | Still waiting, dark mode |
| `stage-2` | Plum | `#A4519C` | Reached out, needs a data check |
| `stage-3` | Orchid | `#D989D8` | Spoken to |
| `stage-4` | Soft pink | `#FF75A3` | Attended, connected, added, single-measure bars |
| `left` | Raspberry | `#B1105B` | Joined a group, then left it |
| `archived` | Mauve grey | `#8C6E89` | Archived, in every chart, and closed reasons |
| `no-requests` | Thistle | `#CDBCCE` | Signed up but no requests yet |
| `needs-first-contact` | Grey lilac | `#A79FAD` | Needs first contact (a neutral, neither red nor green) |
| `shade-1` to `shade-4` | Pink steps | `#FFEAF1` `#FFCBDC` `#FFA4C2` `#FF75A3` | Table cells shaded by share of the column's top value (<25%, 25–50%, 50–75%, 75% and over), with Deep Faith text |
| `shade-1-dark` to `shade-4-dark` | Plum pink steps | `#4C2E46` `#6B3B56` `#8B4767` `#AB5477` | The same cells in dark mode, with white text |

- Still waiting has the strongest contrast in both modes, so the people who
  need a first contact stand out. No stage is red or green: in charts, red
  means needs attention (`error`) and green means on track (`success`).
- On the `#2C2235` dark card every chart colour is at least 3:1 except
  Raspberry (2.2:1). On white, Orchid (2.5:1), Soft pink (2.5:1), Thistle
  (1.8:1) and Grey lilac (2.6:1) are below 3:1. So a chart never relies on
  colour alone: every chart has a legend, labels or counts, and a table view.
- Thistle is pale and greyed on purpose: having no requests yet is not good
  news, so it sits back.
- Never fade a chart colour to mark a week, month or quarter that isn't over:
  a paler Blackberry looks like Archived. Keep the bar solid and say in text
  that the period is still in progress.
- Stacked bars keep a 2px gap between segments so neighbouring colours stay
  apart for colour-blind readers.

### Showing a stage outside a chart

- A stage badge is white with a thin border, dark text and an 8px dot in the
  stage colour. Never fill the badge with the stage colour: white and dark text
  are both hard to read on some of them.
- A heading for a stage has the same dot in front of it. Counts beside it stay
  one colour.
- Always write the stage's name next to the dot. The dot is never the only clue.
- Circles mean status. Use another shape for anything else, such as a note.
- On a filled stage circle (the steps a leader ticks in the app), use white text
  on Blackberry and Plum, and Deep Faith text on Orchid and Soft pink.

## Typography

**Allo** is the typeface for VineMe on every surface for now: the mobile app, the website and the Clergy Dashboard. It comes in nine weights (Thin 100 to Black 900), each with an oblique. It is by Josh Puckett, free under the SIL Open Font License 1.1 ([allo.joshpuckett.me](https://allo.joshpuckett.me/), source on [GitHub](https://github.com/joshpuckett/allo)), and installs as the `allo-font` npm package (variable web fonts and CSS).

```yaml
typography:
  display-lg:
    fontFamily: "Allo"
    fontSize: 40px
    fontWeight: 800
    lineHeight: 46px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: "Allo"
    fontSize: 28px
    fontWeight: 800
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: "Allo"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Allo"
    fontSize: 24px
    fontWeight: 800
    lineHeight: 30px
    letterSpacing: -0.015em
  title-lg:
    fontFamily: "Allo"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Allo"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: "Allo"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0em
  body-md:
    fontFamily: "Allo"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0em
  label-lg:
    fontFamily: "Allo"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0em
  label-sm:
    fontFamily: "Allo"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.08em
```

## Layout & Spacing

Mobile screens use a fluid single-column layout with `16px`–`24px` page margins and a persistent bottom navigation dock. Web and clergy dashboard views use a fixed-max-width (`1280px`) 12-column grid with a persistent left navigation rail and `24px` gutters. A strict `8px` spacing scale (with `4px` half-steps) keeps cards, lists, and form controls aligned.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

VineMe favors flat, breathable tonal layering over heavy drop shadows. In Light Mode, primary content sits on **Pure White** (`#FFFFFF`), editorial callouts and featured group cards step onto **Warm Cream** (`#FFFDF5`), and subtle `1px` `outline-variant` (`#EEDDF3`) borders define card boundaries cleanly. In Dark Mode, the base canvas uses deep plum (`#19101F`), sidebars and callouts step to `#221827`, cards sit on `#261C2C`, and `1px` `#473B4E` borders keep surfaces crisp without harsh glare.

## Shapes

Generous, friendly corner radii echo the organic interconnected nodes of the VineMe mark. Buttons and chips use pill radii (`full`), cards use `16px`–`20px`, and nested badges or avatars step down cleanly inside padded containers.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Motion feels warm, unhurried, and human. Interactive state changes respond in `120ms`, while drawers and group detail sheets enter with a gentle deceleration curve (`240ms`). Nothing loops or bounces purely for decoration, and `prefers-reduced-motion` is respected everywhere.

Use one centred six-dot Circle for an initial page load (3.2 seconds per loop). Wait for the page’s figures together. Reserve the three-dot Turn for an isolated action such as a button. Keep repeated cards and image placeholders still, retain visible data during background refreshes and use a progress bar for measurable work. With reduced motion, show the corresponding static mark.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Every piece of VineMe copy should sound like a welcoming friend introducing you to people you will love knowing.

- **Welcoming:** Warm, hospitable, and personal ("Find your people", "Connect and belong"), never corporate or transactional ("Optimize your social network").
- **Clear & Direct:** Action-oriented and simple ("1. Find a group. 2. Request or refer. 3. Meet and belong."), never jargon-heavy.
- **Trustworthy:** Reassuring about safety, pastoral vetting, and permission-based privacy—never pushy or careless with personal contact details.
- **Christ-Centered:** Rooted in genuine faith, shared life, and church family hospitality—never preachy, exclusive, or detached from everyday life.
- **Button & Action Labels:** Use clear verb phrases naming the outcome ("Request to join", "Refer a friend", "Approve leader"), never generic "Submit" or "OK".

## Components

Component implementations live as individual HTML sticker sheet files in
`design/components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `design/components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `design/components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `design/components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Typography** → `design/components/typography.html` — `typography-display`, `typography-body`, `typography-label`

<!-- Everything below this line is VineMe-specific guidance for agents. -->

## Where this applies

| Surface | Code | Status |
|---|---|---|
| Mobile app | Tokens in `apps/mobile/src/theme/`, primitives in `apps/mobile/src/components/ui/` | Uses Figtree; moves to Allo (decision 1). Theme does not match this file yet (`#FF0083` button fills, light/dark palettes differ). Migration is separate work. |
| Website (marketing pages) | `apps/web/app/globals.css`, `apps/web/tailwind.config.ts` | Still loads Nunito; moves to Allo (decision 1). Colours not yet checked against this file. |
| Clergy dashboard | `apps/web/app/dashboard/DESIGN.md` (coss ui, `.admin-theme`) | Its scoped guide covers layout and components. It still loads Cal Sans for headings; that moves to Allo (decision 1). It keeps its sticky top bar for now (decision 5). |

The HTML files in `design/components/` show how each component should look.
They are Tailwind/HTML references, not code to paste into React Native. Build the
same look with the theme tokens and the existing primitives.

## Rules for agents

1. **No raw values in screens.** Never hard-code a colour, font size, font
   family, spacing or radius in a screen or feature component. Use theme tokens.
   If a value you need is in this file but missing from the theme, add it to the
   theme (`apps/mobile/src/theme/tokens/` on mobile) and use it from there.
2. **Reuse before you build.** Check `apps/mobile/src/components/ui/` (mobile)
   or `apps/web/components/ui/` (web) for an existing component first. Extend a
   primitive with a variant rather than styling a one-off copy.
3. **Magenta is an accent, not body text.** `#FF0083` on white is 3.8:1, which
   fails WCAG AA for normal-size text. Use it for icons, active indicators, dots
   and large graphics. Filled buttons and other filled controls use the
   `primary` token (`#BA005C` in light mode) with `on-primary` text.
4. **Text is Deep Faith.** Headlines and body use `on-surface` (`#2C2235` in
   light mode), secondary text uses `on-surface-variant`. Never pure black.
5. **Status colours mean status.** Success is green (`success` tokens), errors
   are red (`error`). Pink never means success. On the dashboard, red and green
   only ever mean "needs attention" and "on track" (see `apps/web/AGENTS.md`).
6. **One primary action per screen.** Other actions use the secondary or
   tertiary button styles.
7. **Touch targets are at least 44px** high and wide.
8. **Labels say what happens.** Buttons use verb phrases ("Request to join",
   "Refer a friend"), never "Submit" or "OK". Follow "Voice & Content Strategy".
9. **Support light and dark.** Use the semantic `light`/`dark` tokens
   (`surface`, `on-surface`, `primary`…), never a raw brand colour for a
   surface or text, so both modes work.
10. **Respect reduced motion.** Use the `motion` durations above and turn off
   non-essential animation when the OS asks for reduced motion.
11. **Unsettled design questions stop the work.** If a task needs a design
    choice this file doesn't make, ask rather than pick.

## Design decisions

Agreed by Jacob on 9 December 2026 as a starting point. The product designer
can change any of these; update this list when they do.

1. **Allo everywhere, for now** (Dan, December 2026): mobile app, website
   and dashboard. This replaces the starting choice of Nunito. The mobile app
   (Figtree), the website (Nunito) and dashboard headings (Cal Sans) move to
   Allo when their themes are migrated.
2. **Accessible interactive colours:** filled buttons use `primary`
   (`#BA005C` light, `#FFB1C5` dark). `#FF0083` with white text fails WCAG AA,
   so it is not used as a button fill.
3. **One magenta, one plum:** Joyful Flame `#FF0083` and Deep Faith `#2C2235`
   are the brand colours. Vine Magenta (`#FF0080`) and Deep Plum (`#281E2E`)
   are retired.
4. **Dark mode is supported.** Use the `dark` palette above.
5. **Dashboard navigation stays a sticky top bar for now.** A side navigation
   rail (as "Layout & Spacing" describes) is likely later; don't change it
   unless a task asks for it.
6. **Status colours follow the dashboard** (Dan, December 2026): emerald,
   amber, blue and red, as in "Status colours", replace the darker Stitch
   success (`#006E18`) and error (`#BA1A1A`).
7. **Chart palette** (Dan, December 2026, DEV-10): the chart colours and
   four table shades in "Chart colours". Joyful Flame is no longer a chart
   colour, because it clashed with buttons. Only the still waiting colour
   and the table shades change between light and dark mode. Stages outside
   charts are shown as a dot beside dark text.

## Changing the design

The full process is in [Design to code](docs/guides/design-system.md). In short:

- Explore in any design tool (the team uses Paper today). Decisions land here,
  through a PR, like any other code. Update the YAML tokens and the prose
  together, and add or replace reference files in `design/components/`.
- Update the code tokens to match (`apps/mobile/src/theme/tokens/`,
  `apps/web/app/globals.css`) in the same PR.
- A token change restyles every app at once, so the PR shows screenshots of
  its effect across the apps, in light and dark mode. Dan and Olly review every
  token change.
- Record a choice that changes a rule above in "Design decisions".
- After the PR merges, the designer updates the design tool to match this file.
- Components can go from the design tool straight into code, but every value
  must be a token. If no token fits, change this file first.
- Keep design tool API keys out of the repo (this repo is public).
