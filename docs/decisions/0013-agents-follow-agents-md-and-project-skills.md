# ADR-0013: AI agents follow AGENTS.md and the project skills; people own intent and high-risk review

- **Status:** Proposed (drafted from Jacob's "How we build VineMe together" deck; to confirm with Olly and Jacob)
- **Date:** 2026-12-03
- **Deciders:** Jacob, Olly (to confirm)
- **Scope:** cross-cutting
- **Related:** [AGENTS.md](../../AGENTS.md), `.agents/skills/`, [maintaining-docs.md](../maintaining-docs.md)

## Context

Most VineMe code is now written with AI coding agents (Claude Code, Codex, Cursor). Without shared rules, each agent and each person's setup would follow different conventions.

## Decision

We will:

- Keep the house rules in **AGENTS.md** (a root file plus one each for mobile, web and supabase). Every tool reads it; CLAUDE.md points to it.
- Keep reusable workflows as **project skills** in `.agents/skills/` (symlinked at `.claude/skills`): write-spec, implement-issue, supabase-migration, pre-pr-verify, church-data-protection and security-audit.
- Split responsibility: **people** own intent, trust boundaries and high-risk review; **agents** build from the spec, write tests and run the checks.
- Update the docs in the same PR as the code ([maintaining-docs.md](../maintaining-docs.md) says which).
- Record big decisions (a new library, data ownership, auth or RLS patterns) as an ADR, opened as Proposed.
- Never commit AI tool or MCP configs such as `.mcp.json`, because they hold personal tokens.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Shared AGENTS.md and skills (chosen) | Same rules for every tool and person | Rules must be kept current |
| Each person configures their own tool | No upkeep | Inconsistent code, decisions undone by accident |

## Consequences

- **Good:** an agent picking up an issue follows the same process as a person.
- **Trade-off:** stale rules or skills mislead every agent at once, so AGENTS.md and skills changes are risk:medium.
