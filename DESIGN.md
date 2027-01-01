---
name: "VineMe Design System"
description: "Warm, welcoming design system for VineMe: white and plum surfaces, Deep Faith text, Joyful Flame pink for actions, and Allo type, with --vm-* tokens shared by the design tool and the code."
---

> **Source of truth.** This file is the source of truth for how VineMe looks
> and sounds, and the product designers (Dan and Esther) own it. It follows the
> open [DESIGN.md format](https://github.com/google-labs-code/design.md): YAML
> tokens plus prose. This version (December 2026, #605) replaced the first one,
> which was generated in Google Stitch. Its tokens come from the component
> audit in the design tool and use the same `--vm-*` names there and in code.
> The previous file is kept for reference at
> [`design/archive/DESIGN-2026-12.md`](design/archive/DESIGN-2026-12.md).

## Overview

VineMe exists to make a big church feel small, helping Christians discover local connect groups, invite friends and grow in faith side by side. The interface stays open and quiet: white surfaces in light mode and deep plum in dark mode, **Deep Faith** for text, and **Joyful Flame** pink for the things people can act on.

## Token names

Every token is a CSS custom property, named the same way in the design tool and in code:

- `--vm-color-*`: light mode colours.
- `--vm-dark-color-*`: the same colours in dark mode. Every light colour that changes in dark mode has a dark twin with the same name after `dark-`.
- `--vm-text-<role>-size` and `--vm-text-<role>-leading`: the type roles.
- `--vm-font-*`, `--vm-space-*`, `--vm-size-control-*`, `--vm-radius-*`: family and weights, spacing, control heights and radii.

On the web, `apps/web/app/globals.css` defines them all. Components don't read them directly: they use the semantic names (`--background`, `--primary`, `--chart-stage-1` and so on, and Tailwind utilities such as `bg-primary` or `text-muted-foreground`), which point at the light tokens and switch to the dark ones in dark mode.

## Colors

- **Joyful Flame (`#FF0083`):** the brand pink, and the `primary` colour: filled buttons, links, focus rings, active states and selected pins. Not a chart colour, so a chart never looks like something to tap.
- **Berry Rose (`#E82B7B`):** a softer brand accent for promotional highlights.
- **Deep Faith (`#2C2235`):** text in light mode, and the hue behind the dark mode surfaces.
- **Warm Cream (`#FFFDF5`) / Beige (`#FFFBEE`):** text in dark mode, and warm section backgrounds in light mode.
- **Tints:** `primary-tint` and the status tints are see-through fills for badges and selected rows, always with their `-foreground` text colour on top.

```yaml
colors:
  brand:
    "--vm-color-brand-joyful-flame": "#FF0083"
    "--vm-color-brand-deep-faith": "#2C2235"
    "--vm-color-brand-warm-cream": "#FFFDF5"
    "--vm-color-brand-beige": "#FFFBEE"
    "--vm-color-brand-berry-rose": "#E82B7B"
  light:
    "--vm-color-background": "#FFFFFF"
    "--vm-color-foreground": "#2C2235"
    "--vm-color-card": "#FFFFFF"
    "--vm-color-card-foreground": "#2C2235"
    "--vm-color-popover": "#FFFFFF"
    "--vm-color-popover-foreground": "#2C2235"
    "--vm-color-sidebar": "oklch(98.5% 0 0)"
    "--vm-color-secondary": "rgb(0 0 0 / 4%)"
    "--vm-color-secondary-foreground": "#2C2235"
    "--vm-color-muted": "rgb(0 0 0 / 4%)"
    "--vm-color-muted-foreground": "rgb(44 34 53 / 65%)"
    "--vm-color-accent": "rgb(0 0 0 / 4%)"
    "--vm-color-accent-foreground": "#2C2235"
    "--vm-color-border": "rgb(0 0 0 / 8%)"
    "--vm-color-input": "rgb(44 34 53 / 15%)"
    "--vm-color-ring": "#FF0083"
    "--vm-color-primary": "#FF0083"
    "--vm-color-primary-foreground": "#FFFFFF"
    "--vm-color-primary-tint": "rgb(255 0 131 / 10%)"
    "--vm-color-primary-tint-foreground": "#B3005C"
    "--vm-color-destructive": "oklch(63.7% 0.237 25.3)"
    "--vm-color-destructive-foreground": "oklch(50.5% 0.213 27.5)"
    "--vm-color-destructive-tint": "oklch(63.7% 0.237 25.3 / 8%)"
    "--vm-color-info": "oklch(62.3% 0.214 259.8)"
    "--vm-color-info-foreground": "oklch(48.8% 0.243 264.4)"
    "--vm-color-info-tint": "oklch(62.3% 0.214 259.8 / 8%)"
    "--vm-color-success": "oklch(69.6% 0.17 162.5)"
    "--vm-color-success-foreground": "oklch(50.8% 0.118 165.6)"
    "--vm-color-success-tint": "oklch(69.6% 0.17 162.5 / 8%)"
    "--vm-color-warning": "oklch(76.9% 0.188 70.1)"
    "--vm-color-warning-foreground": "oklch(55.5% 0.163 49)"
    "--vm-color-warning-tint": "oklch(76.9% 0.188 70.1 / 8%)"
    "--vm-color-chart-stage-1": "#41223D"
    "--vm-color-chart-stage-2": "#A4519C"
    "--vm-color-chart-stage-3": "#D989D8"
    "--vm-color-chart-stage-4": "#FF75A3"
    "--vm-color-chart-left": "#B1105B"
    "--vm-color-chart-archived": "#8C6E89"
    "--vm-color-chart-no-requests": "#CDBCCE"
    "--vm-color-chart-needs-first-contact": "#A79FAD"
    "--vm-color-chart-shade-1": "#FFEAF1"
    "--vm-color-chart-shade-2": "#FFCBDC"
    "--vm-color-chart-shade-3": "#FFA4C2"
    "--vm-color-chart-shade-4": "#FF75A3"
    "--vm-color-stage-bar-open": "#3B3143"
    "--vm-color-avatar-1": "#FFE0EF"
    "--vm-color-avatar-1-foreground": "#B0005B"
    "--vm-color-avatar-2": "#E6E1F2"
    "--vm-color-avatar-2-foreground": "#2C2235"
    "--vm-color-avatar-3": "#DDF3E4"
    "--vm-color-avatar-3-foreground": "#1E6B3A"
    "--vm-color-avatar-4": "#FFF1D6"
    "--vm-color-avatar-4-foreground": "#7A4500"
    "--vm-color-avatar-5": "#E1ECF7"
    "--vm-color-avatar-5-foreground": "#1F4E79"
    "--vm-color-avatar-6": "#EDEBF0"
    "--vm-color-avatar-6-foreground": "#2C2235"
    "--vm-color-category-service": "var(--vm-color-primary)"
    "--vm-color-category-church": "#96115C"
    "--vm-color-category-outside": "var(--vm-color-brand-deep-faith)"
  dark:
    "--vm-dark-color-background": "#19101F"
    "--vm-dark-color-background-dim": "#140A19"
    "--vm-dark-color-foreground": "#FFFDF5"
    "--vm-dark-color-sidebar": "#221827"
    "--vm-dark-color-card": "#261C2C"
    "--vm-dark-color-card-foreground": "#FFFDF5"
    "--vm-dark-color-popover": "#372C3D"
    "--vm-dark-color-popover-foreground": "#FFFDF5"
    "--vm-dark-color-secondary": "rgb(255 255 255 / 8%)"
    "--vm-dark-color-secondary-foreground": "#FFFDF5"
    "--vm-dark-color-muted": "#372C3D"
    "--vm-dark-color-muted-foreground": "#D1C1D7"
    "--vm-dark-color-accent": "rgb(255 255 255 / 8%)"
    "--vm-dark-color-accent-foreground": "#FFFDF5"
    "--vm-dark-color-border": "#473B4E"
    "--vm-dark-color-input": "#9A8CA0"
    "--vm-dark-color-ring": "#FF0083"
    "--vm-dark-color-primary": "#FF0083"
    "--vm-dark-color-primary-foreground": "#FFFFFF"
    "--vm-dark-color-primary-tint": "rgb(255 0 131 / 16%)"
    "--vm-dark-color-primary-tint-foreground": "#FFB1C5"
    "--vm-dark-color-destructive": "#FF6467"
    "--vm-dark-color-destructive-foreground": "#FFA2A2"
    "--vm-dark-color-destructive-tint": "#4E2D3D"
    "--vm-dark-color-info": "#51A2FF"
    "--vm-dark-color-info-foreground": "#8EC5FF"
    "--vm-dark-color-info-tint": "#323655"
    "--vm-dark-color-success": "#00D492"
    "--vm-dark-color-success-foreground": "#5EE9B5"
    "--vm-dark-color-success-tint": "#253E44"
    "--vm-dark-color-warning": "#FFB900"
    "--vm-dark-color-warning-foreground": "#FFD230"
    "--vm-dark-color-warning-tint": "#4E3A2D"
    "--vm-dark-color-chart-stage-1": "#FFE8EA"
    "--vm-dark-color-chart-stage-2": "#A4519C"
    "--vm-dark-color-chart-stage-3": "#D989D8"
    "--vm-dark-color-chart-stage-4": "#FF75A3"
    "--vm-dark-color-chart-left": "#B1105B"
    "--vm-dark-color-chart-archived": "#8C6E89"
    "--vm-dark-color-chart-no-requests": "#CDBCCE"
    "--vm-dark-color-chart-needs-first-contact": "#A79FAD"
    "--vm-dark-color-chart-shade-1": "#4C2E46"
    "--vm-dark-color-chart-shade-2": "#6B3B56"
    "--vm-dark-color-chart-shade-3": "#8B4767"
    "--vm-dark-color-chart-shade-4": "#AB5477"
    "--vm-dark-color-stage-bar-open": "#43384A"
    "--vm-dark-color-avatar-1": "#4A1D35"
    "--vm-dark-color-avatar-1-foreground": "#FFB1C5"
    "--vm-dark-color-avatar-2": "#3A3248"
    "--vm-dark-color-avatar-2-foreground": "#E6E1F2"
    "--vm-dark-color-avatar-3": "#1F3A2B"
    "--vm-dark-color-avatar-3-foreground": "#9EE0B4"
    "--vm-dark-color-avatar-4": "#45331A"
    "--vm-dark-color-avatar-4-foreground": "#FFD58A"
    "--vm-dark-color-avatar-5": "#1E3047"
    "--vm-dark-color-avatar-5-foreground": "#A9C9EA"
    "--vm-dark-color-avatar-6": "#372C3D"
    "--vm-dark-color-avatar-6-foreground": "#E5DFEA"
    "--vm-dark-color-category-service": "var(--vm-dark-color-primary)"
    "--vm-dark-color-category-church": "#D0559A"
    "--vm-dark-color-category-outside": "var(--vm-dark-color-muted-foreground)"
```

### Status colours

Status colours mean status and nothing else. Each has a base (dots, icons, bars), a `-foreground` for text and a `-tint` for badge backgrounds. Dark mode moves one step lighter so they stay visible on dark cards.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `success` (Emerald) | `oklch(69.6% 0.170 162.5)` | `#00D492` | Connected, on track |
| `warning` (Amber) | `oklch(76.9% 0.188 70.1)` | `#FFB900` | Pending |
| `info` (Blue) | `oklch(62.3% 0.214 259.8)` | `#51A2FF` | Waiting, notes |
| `destructive` (Red) | `oklch(63.7% 0.237 25.3)` | `#FF6467` | Errors, needs attention |

The light values are Tailwind's 500 steps (700 for `-foreground`); dark mode uses the 400 and 300 steps.

### Chart colours

Every chart uses the `chart` tokens and nothing else. They are the same in light and dark mode except `chart-stage-1` and the four table shades. Joyful Flame stays the action colour and is not a chart colour.

| Token | Name | Light | Dark | Used for |
|---|---|---|---|---|
| `chart-stage-1` | Blackberry / Blush | `#41223D` | `#FFE8EA` | Still waiting: not contacted, not yet connected, pending |
| `chart-stage-2` | Plum | `#A4519C` | same | Reached out, needs a data check |
| `chart-stage-3` | Orchid | `#D989D8` | same | Spoken to |
| `chart-stage-4` | Soft pink | `#FF75A3` | same | Attended, connected, added, single-measure bars |
| `chart-left` | Raspberry | `#B1105B` | same | Joined a group, then left it |
| `chart-archived` | Mauve grey | `#8C6E89` | same | Archived, in every chart, and closed reasons |
| `chart-no-requests` | Thistle | `#CDBCCE` | same | Signed up but no requests yet |
| `chart-needs-first-contact` | Grey lilac | `#A79FAD` | same | Needs first contact (a neutral, neither red nor green) |
| `chart-shade-1` to `-4` | Pink steps | `#FFEAF1` `#FFCBDC` `#FFA4C2` `#FF75A3` | `#4C2E46` `#6B3B56` `#8B4767` `#AB5477` | Table cells shaded by share of the column's top value (<25%, 25–50%, 50–75%, 75% and over) |
| `stage-bar-open` | Plum grey | `#3B3143` | `#43384A` | An open stage accordion bar on Follow-ups |

- Still waiting has the strongest contrast in both modes, so the people who need a first contact stand out. No stage is red or green: in charts, red means needs attention and green means on track.
- Some chart colours are below 3:1 on white (Orchid, Soft pink, Thistle, Grey lilac) or on dark cards (Raspberry). So a chart never relies on colour alone: every chart has a legend, labels or counts, and a table view.
- Never fade a chart colour to mark a period that isn't over. Keep the bar solid and say in text that the period is still in progress.
- Stacked bars keep a 2px gap between segments so neighbouring colours stay apart for colour-blind readers.

### Showing a stage outside a chart

- A stage badge is white with a thin border, dark text and an 8px dot in the stage colour. Never fill the badge with the stage colour.
- A heading for a stage has the same dot in front of it. Counts beside it stay one colour.
- Always write the stage's name next to the dot. The dot is never the only clue.
- Circles mean status. Anything else gets another shape: a note is a small info-blue diamond.
- On a filled stage circle, use white text on Blackberry and Plum, and Deep Faith text on Orchid and Soft pink.

### Avatars and categories

- **Avatars** without a photo use one of six pastel pairs (`avatar-1` to `avatar-6`, each with its `-foreground` for the initials), picked by a hash of the person's id (`avatarColor` in `@vineme/shared`), so a person keeps the same colour everywhere. Never pick it from a name.
- **Group categories** colour a group card's border and its labelled dot: `category-service` (pink, a group in this service), `category-church` (deep pink, another service in the church) and `category-outside` (Deep Faith, outside the church). The dot always has its label beside it.

## Typography

**Allo** is the typeface for VineMe on every surface: the website, the Clergy Dashboard and, once it moves (#608), the mobile app. It is by Josh Puckett, free under the SIL Open Font License 1.1 ([allo.joshpuckett.me](https://allo.joshpuckett.me/), source on [GitHub](https://github.com/joshpuckett/allo)), and comes from the `allo-font` npm package. The web uses its "Friendly" variable file (weights 100–900, roundness fixed at 50, Allo's default).

Turn on the `ss03` stylistic set everywhere (`font-feature-settings: "ss03"`). It gives Allo open 4, 6 and 9, which read better in counts and phone numbers.

### Weight ladder

| Weight | Token | Used for |
|---|---|---|
| 400 | `--vm-font-weight-regular` | Anything people read: body, descriptions, input text |
| 500 | `--vm-font-weight-medium` | Meta: dates, counts, secondary details |
| 600 | `--vm-font-weight-semibold` | Labels, buttons, tabs, chips |
| 700 | `--vm-font-weight-bold` | Section and card titles |
| 800 | `--vm-font-weight-extrabold` | Page titles and display |

900 (`--vm-font-weight-black`) is kept for the marketing site's largest headlines only.

### Type roles

Each role has a size and a line height. On the web they are Tailwind utilities named `text-vm-<role>` (for example `text-vm-body-md`).

| Role | Size / leading | Weight | Used for |
|---|---|---|---|
| `hero` | 56 / 60 | 800 | Marketing hero headline |
| `display` | 40 / 46 | 800 | Marketing section headlines |
| `page` | 32 / 38 | 800 | Page titles (web) |
| `page-mobile` | 26 / 32 | 800 | Page titles on a phone |
| `section` | 24 / 30 | 700 | Section headings |
| `card` | 18 / 24 | 700 | Card titles (web) |
| `card-mobile` | 20 / 26 | 700 | Card titles in the app |
| `item` | 16 / 22 | 600 | List item names |
| `body-lg` | 16 / 24 | 400 | Body on a phone, long reading |
| `body-md` | 14 / 21 | 400 | Body on desktop |
| `body-sm` | 12 / 16 | 400 | Help text, captions |
| `meta` | 14 / 20 | 500 | Dates, counts and details beside a title |
| `label-2xl` / `label-xl` / `label-lg` / `label-md` / `label-sm` | 18 / 24, 16 / 24, 14 / 20, 12 / 16, 12 / 16 | 600 | Buttons and labels, by control size |
| `number` | 14 / 20 | 600 | Numbers in tables and badges |
| `metric-lg` / `metric-md` | 32 / 38, 20 / 26 | 700 | Dashboard stat cards |

```yaml
font:
  "--vm-font-sans": "Allo"
  "--vm-font-weight-regular": "400"
  "--vm-font-weight-medium": "500"
  "--vm-font-weight-semibold": "600"
  "--vm-font-weight-bold": "700"
  "--vm-font-weight-extrabold": "800"
  "--vm-font-weight-black": "900"
type-roles:
  "--vm-text-body-sm-size": "12px"
  "--vm-text-body-sm-leading": "16px"
  "--vm-text-label-sm-size": "12px"
  "--vm-text-label-sm-leading": "16px"
  "--vm-text-label-md-size": "12px"
  "--vm-text-label-md-leading": "16px"
  "--vm-text-body-md-size": "14px"
  "--vm-text-body-md-leading": "21px"
  "--vm-text-meta-size": "14px"
  "--vm-text-meta-leading": "20px"
  "--vm-text-label-lg-size": "14px"
  "--vm-text-label-lg-leading": "20px"
  "--vm-text-number-size": "14px"
  "--vm-text-number-leading": "20px"
  "--vm-text-body-lg-size": "16px"
  "--vm-text-body-lg-leading": "24px"
  "--vm-text-item-size": "16px"
  "--vm-text-item-leading": "22px"
  "--vm-text-label-xl-size": "16px"
  "--vm-text-label-xl-leading": "24px"
  "--vm-text-card-size": "18px"
  "--vm-text-card-leading": "24px"
  "--vm-text-label-2xl-size": "18px"
  "--vm-text-label-2xl-leading": "24px"
  "--vm-text-metric-md-size": "20px"
  "--vm-text-metric-md-leading": "26px"
  "--vm-text-card-mobile-size": "20px"
  "--vm-text-card-mobile-leading": "26px"
  "--vm-text-section-size": "24px"
  "--vm-text-section-leading": "30px"
  "--vm-text-page-mobile-size": "26px"
  "--vm-text-page-mobile-leading": "32px"
  "--vm-text-page-size": "32px"
  "--vm-text-page-leading": "38px"
  "--vm-text-metric-lg-size": "32px"
  "--vm-text-metric-lg-leading": "38px"
  "--vm-text-display-size": "40px"
  "--vm-text-display-leading": "46px"
  "--vm-text-hero-size": "56px"
  "--vm-text-hero-leading": "60px"
```

## Layout & Spacing

Spacing uses a 4px scale (`--vm-space-1` is 4px up to `--vm-space-12` at 48px).

- **Phones:** a single column with **20px** side margins (`--vm-space-5`), on the website at phone widths and in the app.
- **Web:** the dashboard and website keep a maximum width of `1280px` with 24px gutters.
- **Control heights:** buttons, inputs and selects share heights. On the web they are 32, 36 and 40px (`--vm-size-control-sm`, `-default`, `-lg`, Tailwind `h-control-sm`, `h-control`, `h-control-lg`). On mobile they are 36, 40 and 44px (`--vm-size-control-mobile-*`). Anything tapped on a phone still gets a 44px target.

## Elevation & Depth

VineMe uses flat tonal layers over heavy shadows. In light mode, content sits on white with 1px borders (`--vm-color-border`, black at 8%). In dark mode the page is `#19101F`, the sidebar `#221827`, cards `#261C2C` and popovers and menus `#372C3D`, with `#473B4E` borders.

## Shapes

Buttons, chips and search fields are pills (`--vm-radius-full`). Cards use 16px (`--vm-radius-2xl`), inputs, menus and popovers 8px (`--vm-radius-lg`), and badges and small tags 4–6px.

```yaml
spacing:
  "--vm-space-1": "4px"
  "--vm-space-2": "8px"
  "--vm-space-3": "12px"
  "--vm-space-4": "16px"
  "--vm-space-5": "20px"
  "--vm-space-6": "24px"
  "--vm-space-7": "28px"
  "--vm-space-8": "32px"
  "--vm-space-9": "36px"
  "--vm-space-10": "40px"
  "--vm-space-11": "44px"
  "--vm-space-12": "48px"
control-heights:
  "--vm-size-control-sm": "32px"
  "--vm-size-control-default": "36px"
  "--vm-size-control-lg": "40px"
  "--vm-size-control-mobile-sm": "36px"
  "--vm-size-control-mobile-default": "40px"
  "--vm-size-control-mobile-lg": "44px"
rounded:
  "--vm-radius-xs": "2px"
  "--vm-radius-sm": "4px"
  "--vm-radius-md": "6px"
  "--vm-radius-lg": "8px"
  "--vm-radius-xl": "12px"
  "--vm-radius-2xl": "16px"
  "--vm-radius-3xl": "24px"
  "--vm-radius-full": "9999px"
```

## Dark mode

Every surface supports dark mode. On the web it follows the system setting: the root layout adds the `dark` class to `<html>` when the system is dark, and the semantic variables switch to the `--vm-dark-*` tokens. Use the semantic names (`bg-background`, `text-foreground`, `bg-card`), never a brand colour, for surfaces and text, so both modes work. A manual light/dark switch is not built. _TODO: confirm with Dan whether one is wanted._

## Motion & Micro-interaction

Motion feels warm, unhurried and human. Interactive state changes respond in `120ms`, while drawers and group detail sheets enter with a gentle deceleration curve (`240ms`). Nothing loops or bounces purely for decoration, and `prefers-reduced-motion` is respected everywhere.

Use one centred six-dot Circle for an initial page load (3.2 seconds per loop). Wait for the page's figures together. Reserve the three-dot Turn for an isolated action such as a button. Keep repeated cards and image placeholders still, retain visible data during background refreshes and use a progress bar for measurable work. With reduced motion, show the corresponding static mark.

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

The component audit in the design tool (the VineMe file in Paper) is the reference for how each component looks, in light and dark mode, on the web and on mobile. Web components live in `apps/web/components/ui/` and follow the audit's "Web desired" designs; `apps/web/app/dashboard/DESIGN.md` lists them and when to use each. Mobile components live in `apps/mobile/src/components/ui/`; they move in #608.

The older HTML sticker sheets in `design/components/` (badge, button, card, typography) predate the audit and still show the first DESIGN.md's colours. Where they disagree with the audit, the audit is right.

<!-- Everything below this line is VineMe-specific guidance for agents. -->

## Where this applies

| Surface | Code | Status |
|---|---|---|
| Website (marketing pages) | `apps/web/app/globals.css` | On the `--vm-*` tokens, Allo and dark mode, with the shared components from `apps/web/components/ui/`. |
| Clergy dashboard | `apps/web/app/globals.css`; layout and components in `apps/web/app/dashboard/DESIGN.md` | On the `--vm-*` tokens, Allo and dark mode, with the audited components. Charts on phones move in #607. It keeps its sticky top bar for now (decision 6). |
| Docs site | `docs/.vitepress/theme/custom.css` | Allo, with its own VitePress colours and dark mode (not on the `--vm-*` tokens). |
| Mobile app | Tokens in `apps/mobile/src/theme/`, primitives in `apps/mobile/src/components/ui/` | **Not moved yet.** Still Figtree and its own palettes. It moves to these tokens, Allo and the audited components in #608. |

## Rules for agents

1. **No raw values in screens.** Never hard-code a colour, font size, font
   family, spacing or radius in a screen or feature component. Use the
   semantic tokens. If a value you need is in this file but missing from the
   code, add it to the code tokens (`apps/web/app/globals.css`,
   `apps/mobile/src/theme/tokens/`) and use it from there.
2. **Reuse before you build.** Check `apps/web/components/ui/` (web) or
   `apps/mobile/src/components/ui/` (mobile) for an existing component first.
   Extend a primitive with a variant rather than styling a one-off copy.
3. **Pink is for action.** `primary` (`#FF0083`) marks what people can tap or
   what is selected. Don't use it for body text or in charts. White text on it
   is below AA for small text (see decision 2), so button labels are at least
   600 weight and never smaller than 14px.
4. **Text is Deep Faith.** Use `foreground` for headlines and body and
   `muted-foreground` for secondary text. Never pure black.
5. **Status colours mean status.** Success is green, errors are red. Pink never
   means success. On the dashboard, red and green only ever mean "needs
   attention" and "on track" (see `apps/web/AGENTS.md`).
6. **One primary action per screen.** Other actions use the secondary or
   ghost button styles.
7. **Touch targets are at least 44px** high and wide on a phone.
8. **Labels say what happens.** Buttons use verb phrases ("Request to join",
   "Refer a friend"), never "Submit" or "OK". Follow "Voice & Content
   Strategy".
9. **Support light and dark.** Use the semantic tokens (`background`,
   `foreground`, `card`, `primary`…), never a raw brand colour, for a surface
   or text, so both modes work. Check both before you finish.
10. **Follow the weight ladder.** 400 for reading, 500 for meta, 600 for
    labels and buttons, 700 for sections, 800 for page titles.
11. **Respect reduced motion.** Use the `motion` durations above and turn off
    non-essential animation when the OS asks for reduced motion.
12. **Unsettled design questions stop the work.** If a task needs a design
    choice this file doesn't make, ask rather than pick.

## Design decisions

The product designers can change any of these; update this list when they do.

1. **Allo everywhere** (Dan, December 2026): the website, dashboard and docs site now,
   the mobile app in #608. It replaces Nunito (website and docs), Cal Sans (dashboard
   and docs headings) and Figtree (mobile), with the `ss03` open figures on.
2. **Primary is Joyful Flame `#FF0083`, for now** (Dan, December 2026). It
   replaces the darker `#BA005C` from the first DESIGN.md, so buttons match
   the brand. The trade-off: white text on `#FF0083` is 3.8:1, below WCAG AA's
   4.5:1 for normal-size text (it passes for large text, 18.66px bold and
   up). Button labels stay at 600 weight or more. Revisit if accessibility
   testing shows it is a problem.
3. **One magenta, one plum:** Joyful Flame `#FF0083` and Deep Faith `#2C2235`
   are the brand colours. Vine Magenta (`#FF0080`) and Deep Plum (`#281E2E`)
   are retired.
4. **Weight ladder** (Dan, December 2026): 400 read, 500 meta, 600 labels and
   buttons, 700 sections, 800 page titles.
5. **20px side margins on phones** (Dan, December 2026), on the website at
   phone widths and in the app.
6. **Dashboard navigation stays a sticky top bar for now.** A side rail is
   likely later; don't change it unless a task asks for it.
7. **Dark mode on every surface** (Dan, December 2026). On the web it follows
   the system setting. Dark surfaces are the plum steps in "Elevation &
   Depth"; pink stays `#FF0083`.
8. **Status colours follow the dashboard** (Dan, December 2026): emerald,
   amber, blue and red, as in "Status colours".
9. **Chart palette** (Dan, December 2026, DEV-10): the chart colours and four
   table shades in "Chart colours". Joyful Flame is not a chart colour,
   because it clashed with buttons. Stages outside charts are a dot beside
   dark text.
10. **Notes are info blue diamonds** (Dan, December 2026): in a history or
    timeline, circles are statuses and a note is an info-blue diamond.
11. **Control heights** (Dan, December 2026): buttons and inputs share them,
    32/36/40px on the web and 36/40/44px on mobile.

## Changing the design

The full process is in [Design to code](docs/guides/design-system.md). In short:

- Explore in any design tool (the team uses Paper today). Decisions land here,
  through a PR, like any other code. Update the YAML tokens and the prose
  together, using the same `--vm-*` names as the design tool.
- Update the code tokens to match (`apps/web/app/globals.css`, and
  `apps/mobile/src/theme/tokens/` once mobile has moved) in the same PR.
- A token change restyles every app at once, so the PR shows screenshots of
  its effect across the apps, in light and dark mode. Dan and Olly review every
  token change.
- Record a choice that changes a rule above in "Design decisions".
- After the PR merges, the designer updates the design tool to match this file.
- Components can go from the design tool straight into code, but every value
  must be a token. If no token fits, change this file first.
- Keep design tool API keys out of the repo (this repo is public).
