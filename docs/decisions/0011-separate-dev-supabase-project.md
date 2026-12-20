# ADR-0011: Use a separate free Supabase project with dummy data for development

- **Status:** Accepted (Jacob, 7 Dec 2026)
- **Date:** 2026-12-07
- **Deciders:** Jacob
- **Scope:** db, infra
- **Related:** [guides/dummy-data.md](../guides/dummy-data.md), [guides/deployment.md](../guides/deployment.md), [security/access-and-secrets.md](../security/access-and-secrets.md), [#451](https://github.com/VineMe-App/vineme2.0/issues/451)

## Context

Until December 2026 there was one hosted Supabase project, production, holding real people's data. Preview builds, Vercel previews and anything not run locally pointed at it. The Supabase GitHub branching integration was connected, and its persistent `main` branch showed "migrations failed", because production's migration history no longer matches the files in the repo. Opening a PR still creates a per-PR preview branch, billed to the production organisation.

On the Pro plan, Supabase access is per organisation, so anyone given access to a branch also gets access to production.

## Decision

We will keep a second Supabase project, "VineMe Dev Database" (`iacvrqgbtfnqkfserxmo`), in its own free-plan organisation ("VineMe Dev"). It holds only generated dummy data from `supabase/seed.sql` and is built from the repo's migrations. EAS `preview` and `development` builds and Vercel Preview point at it. Production keys are scoped to production only.

Production stays on the Supabase Pro plan in its own organisation ("VineMe Production"), with backups. The Supabase GitHub branching integration stays on there too, so every PR that touches `supabase/` gets a per-PR preview branch built from the repo's migrations and `seed.sql`. Those branches hold only seed data and are billed to the production organisation per branch hour.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Separate free project (chosen) | No cost. Contributors can join the dev org without production access. Fixed URL for EAS and Vercel. Works with the migration history as it is | Free projects pause after a week idle and have no backups (fine for dummy data). Schema has to be pushed to it separately |
| Persistent Supabase branch | Migrations apply automatically from git | About $10/month. Needs production's migration history repaired first. Branch access means production access on Pro |
| Keep using production | Nothing to set up | Real people's data in every preview and test |

## Consequences

- **Good:** Previews, QA, agents and new contributors never need production. `dev-impersonate-user` is limited to this project and to seeded dummy users. It needs an opt-in secret, refuses the production project ref and isn't deployed to production (PR #458).
- **Bad / trade-offs:** The dev project can drift from the repo unless something deploys to it. Per-PR preview branches cost money on the production organisation. The Supabase connector for AI tools is granted one org at a time.
- **Follow-ups:** a GitHub Action to push migrations and functions to the dev project on merge to `dev`; repair production's migration history, so that preview branches (and `supabase db push`) match what production will get on release.
