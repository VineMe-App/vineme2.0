---
name: "VineMe Design System"
description: "Warm, welcoming, and community-centered design system for VineMe, pairing Pure White and Warm Cream surfaces with Deep Plum typography, Vine Magenta accents, and rounded Nunito type."
---

> **Source of truth.** Everything from "Overview" to "Components" is exported
> from the VineMe project in Google Stitch and follows the open
> [DESIGN.md format](https://github.com/google-labs-code/design.md). Change the
> design in Stitch, then re-export it here (see "Keeping this file in sync").
> The sections after "Components" are VineMe's own rules for agents and are
> edited in this repo.

## Overview

VineMe exists to make a big church feel small—helping Christians discover local connect groups, invite friends, and grow in faith side by side. The visual language bridges digital simplicity with genuine human warmth: airy **Pure White** canvases keep interfaces open and uncluttered, **Warm Cream** surfaces invite hospitality, **Deep Plum** grounds every headline and body line with crisp legibility, and **Vine Magenta** acts as an unmistakable beacon for community action.

## Colors

VineMe balances vibrant energy with grounded warmth. Exact brand colors (`vine-magenta`, `berry-rose`, `deep-plum`, `warm-cream`, `pure-white`) are preserved verbatim. Accessible interactive fills (`primary` at `#BA005C` with `#FFFFFF` text) and soft tonal containers (`#FFECEF`) are derived from the Vine Magenta tonal spread so every interactive control clears WCAG AA contrast.

- **Vine Magenta (`#FF0080`) / Joyful Flame (`#FF0083`):** Brand signature accent for focal graphics, active navigation indicators, icons, and community highlights.
- **Berry Rose (`#E82B7B`):** Secondary warm accent for softer tonal contrast and promotional highlights.
- **Deep Plum (`#281E2E`) / Deep Faith (`#2C2235`):** Primary ink color for headlines, body copy, dark splash/brand surfaces, and high-contrast structural elements.
- **Warm Cream (`#FFFDF5`) / Sacred Linen (`#FFFBEE`):** Warm editorial callout backgrounds, featured group cards, reversed marks on dark surfaces, and gentle surface separation.
- **Pure White (`#FFFFFF`):** Primary canvas background to keep interfaces airy, open, and uncluttered.

```yaml
colors:
  vine-magenta: "#FF0080"
  joyful-flame: "#FF0083"
  berry-rose: "#E82B7B"
  deep-plum: "#281E2E"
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
    on-surface: "#281E2E"
    on-surface-variant: "#675A6D"
    outline: "#807286"
    outline-variant: "#EEDDF3"
    success: "#006E18"
    on-success: "#FFFFFF"
    success-container: "#C9FFBE"
    on-success-container: "#002203"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
  dark:
    primary: "#FF84A9"
    on-primary: "#3F001B"
    primary-container: "#8F0045"
    on-primary-container: "#FFD9E1"
    surface: "#221827"
    surface-container: "#372C3D"
    on-surface: "#FFFDF5"
    on-surface-variant: "#D1C1D7"
    outline: "#9A8CA0"
```

## Typography

**Nunito** is the official primary typeface for VineMe. Its balanced rounded terminals and warm, approachable geometry echo the circular node forms of the VineMe mark while maintaining crisp legibility across mobile and web surfaces.

```yaml
typography:
  display-lg:
    fontFamily: "Nunito"
    fontSize: 40px
    fontWeight: 800
    lineHeight: 46px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: "Nunito"
    fontSize: 28px
    fontWeight: 800
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: "Nunito"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: "Nunito"
    fontSize: 24px
    fontWeight: 800
    lineHeight: 30px
    letterSpacing: -0.015em
  title-lg:
    fontFamily: "Nunito"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Nunito"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: "Nunito"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0em
  body-md:
    fontFamily: "Nunito"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0em
  label-lg:
    fontFamily: "Nunito"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0em
  label-sm:
    fontFamily: "Nunito"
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

VineMe favors flat, breathable tonal layering over heavy drop shadows. Primary content sits on **Pure White** (`#FFFFFF`), editorial callouts and featured group cards step onto **Warm Cream** (`#FFFDF5`), and subtle `1px` `outline-variant` (`#EEDDF3`) borders define card boundaries cleanly without visual clutter.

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

<!-- Everything below this line is maintained in the repo, not in Stitch. -->

## Where this applies

| Surface | Code | Status |
|---|---|---|
| Mobile app | Tokens in `apps/mobile/src/theme/`, primitives in `apps/mobile/src/components/ui/` | Theme does not match this file yet (it uses Figtree and `#FF0083` buttons). Migration is a separate piece of work. |
| Website (marketing pages) | `apps/web/app/globals.css`, `apps/web/tailwind.config.ts` | Uses Nunito already. Colours not yet checked against this file. |
| Clergy dashboard | `apps/web/app/dashboard/DESIGN.md` (coss ui, Cal Sans, `.admin-theme`) | Has its own scoped guide. Inside `app/dashboard/**` that guide wins until decision 1 below is settled. |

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
   and large graphics. Body text stays Deep Plum, and the colour for filled
   buttons is still open (decision 2).
4. **Text is Deep Plum.** Headlines and body use `on-surface` (`#281E2E` /
   `#2C2235`), secondary text uses `on-surface-variant`. Never pure black.
5. **Status colours mean status.** Success is green (`success` tokens), errors
   are red (`error`). Pink never means success. On the dashboard, red and green
   only ever mean "needs attention" and "on track" (see `apps/web/AGENTS.md`).
6. **One primary action per screen.** Other actions use the secondary or
   tertiary button styles.
7. **Touch targets are at least 44px** high and wide.
8. **Labels say what happens.** Buttons use verb phrases ("Request to join",
   "Refer a friend"), never "Submit" or "OK". Follow "Voice & Content Strategy".
9. **Respect reduced motion.** Use the `motion` durations above and turn off
   non-essential animation when the OS asks for reduced motion.
10. **Open decisions stop the work.** If a task depends on one of the open
    decisions below, ask rather than pick.

## Open decisions

These need a product decision before the mobile theme is migrated. Until then,
leave existing screens as they are and follow the current theme for the
affected value.

1. **Decision needed: one font everywhere?** This file says Nunito for mobile
   and web. The mobile app uses Figtree and the dashboard uses Cal Sans for
   headings.
2. **Decision needed: button fill colour.** This file uses `#BA005C` for filled
   buttons (6.5:1 with white text, passes AA). The app uses `#FF0083` today
   (3.8:1, fails AA for button labels).
3. **Decision needed: duplicate brand colours.** Stitch lists two magentas
   (`vine-magenta #FF0080`, `joyful-flame #FF0083`) and two plums
   (`deep-plum #281E2E`, `deep-faith #2C2235`), and two creams. The code uses
   `#FF0083` and `#2C2235`. Keep one of each.
4. **Decision needed: dark mode.** Stitch has only part of a dark palette. The
   mobile app has a full dark theme. Support dark mode properly, or ship light
   only for now.
5. **Decision needed: dashboard navigation.** "Layout & Spacing" describes a
   left navigation rail for web. The dashboard uses a sticky top bar today.

## Keeping this file in sync

- The design lives in the Google Stitch project **VineMe**, which also holds
  reference screens for group discovery (mobile) and the clergy dashboard (web).
- To refresh, use the Stitch MCP server (`https://stitch.googleapis.com/mcp`,
  authenticated with an `X-Goog-Api-Key` header). Call `list_design_systems`,
  replace everything from the front matter to "Components" with the exported
  `designMd` (keeping the source-of-truth note and the `design/components/`
  paths), and rewrite `design/components/*.html` from the exported components.
- The Stitch API key is a secret. Keep it in your local MCP config or the cloud
  environment as `STITCH_API_KEY`. Never commit it (this repo is public).
