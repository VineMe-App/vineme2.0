# Design to code

> **Summary.** How a design change gets from a design tool into the mobile app, the website and the Clergy Dashboard. Token changes go through [`DESIGN.md`](../../DESIGN.md), which is the source of truth. Components can go from the design tool straight into code, but only using tokens.

## The rule

`DESIGN.md` is the source of truth for how VineMe looks and sounds. Whatever design tool you use (the team uses Paper today), a decision about tokens reaches the code through a `DESIGN.md` PR. The design tool is where design gets explored. `DESIGN.md` is where it becomes a decision.

If the design tool and `DESIGN.md` disagree, `DESIGN.md` is right, and the design tool gets updated to match. See [ADR-0024](../decisions/0024-design-md-from-stitch.md).

## Who owns what

| What | Where | Owner |
| --- | --- | --- |
| Tokens (colour, type, spacing, radii, motion) and design rules | [`DESIGN.md`](../../DESIGN.md): YAML tokens plus prose | Dan and Esther (product designers), changed by PR |
| Exploration and component designs | A design tool (Paper today) | Dan and Esther |
| Reference components | [`design/components/`](https://github.com/VineMe-App/vineme2.0/tree/dev/design/components) | Dan and Esther |
| Code tokens | Web: `apps/web/app/globals.css` (every `--vm-*` token, with the coss ui and chart variables pointing at them). Mobile: `apps/mobile/src/theme/tokens/` (not on `--vm-*` yet) | Kept in line with `DESIGN.md` |
| Shared components | Mobile: `apps/mobile/src/components/ui/`. Web: `apps/web/components/ui/` | Developers and agents |

## Two paths into code

```mermaid
flowchart LR
  T["Design tool<br/>(e.g. Paper)"] -->|tokens| D["DESIGN.md PR"] --> C["Code tokens"] --> A["Apps"]
  T -->|components| U["components/ui"] --> A
  C -.->|used by| U
```

### 1. Changing a token

For example a new colour, a change to the type scale, a new radius, or a different typeface.

1. **Explore it in your design tool.**
2. **Open a PR that changes `DESIGN.md`:** the YAML tokens **and** the prose that describes them. Tokens use the same `--vm-*` names in the design tool, `DESIGN.md` and code (`--vm-dark-*` for dark mode). If the change alters one of the "Rules for agents", record it under "Design decisions" too.
3. **Update the code tokens in the same PR**, so the apps match `DESIGN.md`. They're the files listed under [Who owns what](#who-owns-what).
4. **Show the effect across the apps.** A token change restyles every app at once. Changing the typeface, for example, changes every screen in the mobile app, the website and the dashboard. Add screenshots to the PR showing the change in each app it touches, in light and dark mode, before and after. The reviewer judges the whole effect, not a YAML diff.
5. **Get it reviewed.** Every token change is reviewed by Dan and Olly. Add them under **Reviewers** (whichever of them didn't write the PR). `reviewer-gate` then waits for both.
6. **After it merges, the designer updates the design tool to match**, so the next design starts from the right values.

### 2. Bringing a component in from the design tool

If your design tool can hand designs to code directly (Paper does this through its MCP), you can take a component from the canvas into `components/ui` without a `DESIGN.md` step. The same rules apply whatever the tool:

- **Every value is a token.** Each colour, font size, spacing and radius in the result must use a theme token, never a value copied off the canvas.
- **No token fits?** Then the design has introduced a new token. Do [path 1](#_1-changing-a-token) first, then build the component.
- **Extend, don't copy.** Add a variant to the existing primitive in `components/ui/` rather than styling a one-off copy ("Rules for agents" 2 in `DESIGN.md`).
- **Show it.** Add screenshots to the PR, in light and dark mode.

## Checking your work

- **On a phone.** Open your PR's QR code in VineMe (Dev) to try the change before it merges ([how](./test-a-pr-on-your-phone.md)).
- **On the web.** Open the PR's Vercel preview. Check the marketing pages and the dashboard.

## Restyling an existing screen

Many screens still hard-code colours and sizes, and the mobile theme doesn't match `DESIGN.md` everywhere yet (see "Where this applies" in `DESIGN.md`). To bring a screen into line:

1. Replace its raw values with theme tokens, and its one-off styles with `components/ui` primitives.
2. If something can't be built from the existing tokens and components, stop and ask a designer. Don't invent a value.
3. Add before and after screenshots, in light and dark mode, to the PR.
4. Aim for no hard-coded design values left in the files you touched.

## Related

- [`DESIGN.md`](../../DESIGN.md): tokens, rules for agents and design decisions
- [ADR-0024](../decisions/0024-design-md-from-stitch.md): why `DESIGN.md` is the source of truth
- [Mobile theme](../../apps/mobile/src/theme/README.md) and [mobile UI components](../../apps/mobile/src/components/ui/README.md)
- [Clergy Dashboard design](../../apps/web/app/dashboard/DESIGN.md): dashboard layout and components
