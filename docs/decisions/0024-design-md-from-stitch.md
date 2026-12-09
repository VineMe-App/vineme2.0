# ADR-0024: Keep one DESIGN.md, exported from Google Stitch, as the design source of truth

- **Status:** Proposed
- **Date:** 2026-12-09
- **Deciders:** Jacob
- **Scope:** cross-cutting
- **Related:** [DESIGN.md](../../DESIGN.md), [apps/web/app/dashboard/DESIGN.md](../../apps/web/app/dashboard/DESIGN.md), [ADR-0014](./0014-agents-follow-agents-md-and-project-skills.md)

## Context

Most UI work is now done by agents, and agents copy whatever styling sits near the code they are changing. The mobile app has a token theme in `apps/mobile/src/theme/`, but in December 2026 about 95 of its 142 screen and component files still had hard-coded colours (about 1,500 hex values) and there were about 630 raw font sizes. The website, the dashboard and the app also use three different fonts.

Jacob set up the VineMe design (colours, type, spacing, radius, motion, voice and key components) in Google Stitch. Stitch exports it in the open [DESIGN.md format](https://github.com/google-labs-code/design.md): YAML tokens plus prose that both people and agents can read.

## Decision

- We keep one `DESIGN.md` at the repo root. Its design sections are exported from the Stitch project "VineMe" and are changed in Stitch, not by hand.
- Component reference HTML from Stitch lives in `design/components/`.
- VineMe's own rules for agents, where the design applies, and agreed design decisions live at the end of the same file and are edited in the repo.
- Design decisions agreed on 9 Dec 2026: Nunito on every surface; Stitch's accessible `primary` (`#BA005C`) for filled controls; `#FF0083` and `#2C2235` as the only brand magenta and plum; light and dark mode supported.
- Every scoped `AGENTS.md` points agents to `DESIGN.md` for UI work. Code tokens (mobile theme, web CSS variables) are brought into line with it in later work.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| DESIGN.md exported from Stitch (chosen) | One file agents already know how to read; design is edited visually; open format | Needs a manual re-export after Stitch changes; Stitch API key must stay out of the repo |
| Only the existing mobile theme docs | No new file | About 1,000 lines of out-of-date docs, mobile only, and agents ignore them today |
| Hand-written DESIGN.md | No external tool | Drifts from what designers see; no visual editor |

## Consequences

- **Good:** agents get one short source for how VineMe looks and sounds, across mobile and web.
- **Bad / trade-offs:** the mobile theme and web CSS don't match it yet, so for a while code and DESIGN.md disagree. Moving the app from Figtree and the dashboard from Cal Sans to Nunito changes how every screen looks.
- **Follow-ups:** migrate the mobile theme tokens to match; add a lint rule against raw colours and font sizes; retire the old theme docs in `apps/mobile/src/theme/`.
