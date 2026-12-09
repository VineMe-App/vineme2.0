---
layout: home

hero:
  name: VineMe docs
  text: From idea to the App Store
  tagline: How we build VineMe with our AI agents, and how the system fits together.
  image:
    src: /vineme-logo-email.png
    alt: VineMe
  actions:
    - theme: brand
      text: How we work
      link: /guides/how-we-work
    - theme: alt
      text: Get set up
      link: /guides/environment-setup

features:
  - icon: 🧰
    title: Get set up
    details: Accounts to ask for, your laptop, your phone and your agent.
    link: /guides/how-we-work#_1-get-set-up
  - icon: 📝
    title: Start with an issue
    details: Every change starts as a GitHub issue. Your agent writes it with you.
    link: /guides/how-we-work#_2-create-an-issue
  - icon: 🤖
    title: Build it with your agent
    details: One prompt takes an issue to a pull request. The skills and hard rules keep it safe.
    link: /guides/how-we-work#_3-implement-it-with-your-agent
  - icon: 📱
    title: Test a PR on your phone
    details: Scan the QR code on the PR and try the change in VineMe (Dev).
    link: /guides/test-a-pr-on-your-phone
  - icon: 🗄️
    title: Change the database
    details: Migrations, the dev and production databases, and who applies what.
    link: /guides/database-migrations
  - icon: 🚀
    title: Release to users
    details: What happens when dev goes to main. Web, app stores and the database.
    link: /guides/how-we-work#_9-releasing-to-users
---

## What VineMe is

VineMe helps people get connected to small groups at their church. Members use the **mobile app** to find and join groups, and to refer friends. Clergy and church admins use the **Clergy Dashboard** (web) to follow up join requests and see how people are getting connected. Both apps share one **Supabase** backend, which also syncs with **ChurchSuite**.

```mermaid
flowchart LR
  M["📱 Mobile app<br/>(Expo)"] --> S[("Supabase")]
  W["💻 Website + Clergy Dashboard<br/>(Next.js)"] --> S
  S <--> C["ChurchSuite"]
```

| Who | What they do |
| --- | --- |
| 🙋 Newcomers | Find a group in the app and ask to join, or get referred by a friend |
| 🧑‍🤝‍🧑 Group leaders | Follow up requests until the person belongs |
| ⛪ Clergy and church admins | Use the Clergy Dashboard to see where people get stuck |

More in the [architecture overview](./architecture/README.md) and the [glossary](./glossary.md).

## For agents

Read [maintaining-docs.md](./maintaining-docs.md) before adding or changing anything in `docs/`. The rules every agent follows are in the root `AGENTS.md`.

::: details Where each kind of doc lives
| Folder | Diátaxis type | Put here | Don't put here |
| --- | --- | --- | --- |
| [`architecture/`](./architecture/) | Explanation | How the system fits together *now*: diagrams, data flow, boundaries. | Step-by-step instructions, history. |
| [`decisions/`](./decisions/) | Explanation (ADRs) | One file per significant decision: context, choice, consequences. Append-only. | Ongoing plans or TODO lists. |
| [`features/`](./features/) | Reference | One folder per product feature: what it does, where the code is, data it touches. | Implementation diaries. |
| [`product/`](./product/) | Explanation | Roadmap (phase 1 vs phase 2), product positioning and competitor comparisons, dated and sourced. | Feature specs (use `features/`). |
| [`security/`](./security/) | Reference | Data protection, safeguarding, access and secrets: what the system does and the checks still open. | Exploitable detail (the repo is public). |
| [`guides/`](./guides/) | How-to | Task-focused instructions: set up, test, migrate, deploy, fix X. | Background explanation. |
| [`guides/runbooks/`](./guides/runbooks/) | How-to | Operational fixes for production issues. | |
| [`guides/how-we-work.md`](./guides/how-we-work.md) | Tutorial | The route in for newcomers: the life of a change. | Detail (link to it instead). |
| [`glossary.md`](./glossary.md) | Reference | Domain words and their single meaning. | |
| [`business-rules.md`](./business-rules.md) | Reference | Product and privacy rules, each with where it's enforced. | Dashboard definitions (those stay in the dashboard glossary). |
| [`archive/`](./archive/) | — | Historical docs kept for context. **Not maintained; may be wrong.** | Anything new. |
| [`_templates/`](./_templates/) | — | Templates for ADRs and feature docs. | |
:::

::: details Every page, by section
### Read first

1. [How we work](./guides/how-we-work.md): from issue to release, with your agent.
2. [Architecture overview](./architecture/README.md): the tech stack diagram and how the pieces talk.
3. [Glossary](./glossary.md): words like *church*, *service*, *group*, *join request*, *referral*.
4. [Business rules](./business-rules.md): the rules you mustn't break by accident.
5. [Decisions index](./decisions/README.md): why things are the way they are.
6. [Security, privacy and safeguarding](./security/README.md): read before touching personal data.
7. [Contributing](../CONTRIBUTING.md): the exact branch, PR and review rules.

### Architecture

- [System overview & tech stack](./architecture/README.md)
- [Backend: Supabase (database, RLS, RPCs, Edge Functions, cron)](./architecture/backend.md)
- [External integrations (ChurchSuite, SendGrid, Twilio, Expo Push, Sentry)](./architecture/integrations.md)
- [Mobile app](./architecture/mobile.md)
- [Web app & Clergy Dashboard](./architecture/web.md)

### Features

- [Features index](./features/README.md)
- [Group leader journey](./features/group-leader-journey/README.md) · [Groups & join requests](./features/groups-and-join-requests/README.md) · [Referrals](./features/referrals/README.md)
- [ChurchSuite integration](./features/churchsuite/README.md) · [Church website embed](./features/church-website-embed/README.md) · [Events (phase 2)](./features/events/README.md)
- Clergy Dashboard rework: [apps/web/docs/dashboard/](../apps/web/docs/dashboard/README.md) (active workstream with its own glossary and decision records)

### Product

- [Roadmap](./product/roadmap.md): phase 1 vs phase 2, and the current documentation and security work
- [VineMe vs Jovo](./product/vineme-vs-jovo.md): how VineMe compares with Jovo, the church messaging app

### Security, privacy and safeguarding

- [Overview](./security/README.md) · [Data protection (UK GDPR)](./security/data-protection.md) · [Safeguarding](./security/safeguarding.md) · [Access and secrets](./security/access-and-secrets.md) · [Security policy](../SECURITY.md)

### Guides

- [Guides index](./guides/README.md)
- [How we work](./guides/how-we-work.md): the life of a change, from setup to release
- [Team workflow](./guides/team-workflow.md): issues, `VineMe 3.0` auto-triage, Slack, Sentry, and AI agents
- [Deployment and releases](./guides/deployment.md): Vercel, Expo EAS, Supabase branching, and preview QA
- [Testing](./guides/testing/README.md) · [Cross-platform testing](./guides/testing/cross-platform.md) · [Admin features testing](./guides/testing/admin-features.md)
- [Environment setup](./guides/environment-setup.md): every env var and secret, per environment
- [Database migrations](./guides/database-migrations.md)
- [Edge Functions](./guides/edge-functions.md)
- [Universal / App Links](./guides/universal-links.md) · [Email verification hosting](./guides/email-verification-hosting.md)
- [Font setup](./guides/font-setup.md)
- Runbook: [SendGrid click-tracking URLs](./guides/runbooks/sendgrid-click-tracking.md)

### Docs that live next to code

| Location | What |
| --- | --- |
| [`apps/web/docs/dashboard/`](../apps/web/docs/dashboard/README.md) | Clergy Dashboard plan, glossary, audit and decisions (`dec-*`). |
| [`apps/web/app/dashboard/DESIGN.md`](../apps/web/app/dashboard/DESIGN.md) | Dashboard design system. |
| [`apps/mobile/src/theme/`](../apps/mobile/src/theme/README.md) | Mobile theme / styling system. |
| [`apps/mobile/src/components/ui/`](../apps/mobile/src/components/ui/README.md) | Mobile UI component library. |
| [`supabase/README.md`](../supabase/README.md) | Pointer into this folder for backend docs. |
:::
