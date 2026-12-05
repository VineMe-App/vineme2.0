# Security Policy

> **Summary.** How to report security or safeguarding vulnerabilities in VineMe responsibly. Because VineMe handles personal and church-membership data (special category data under UK GDPR), please report potential issues privately rather than publicly on GitHub.

## Supported Versions

Security fixes land on `dev` first and are promoted to `main` (production web and subsequent store builds).

| Branch / Release | Status | Notes |
| :--- | :--- | :--- |
| `main` (live web & latest store mobile builds) | Supported | Production environment and active App Store / Play Store releases |
| `dev` | Supported | Active integration branch |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, pull requests, or discussions.** Because `VineMe-App/vineme2.0` is a public repository, public reports expose issues before a fix can reach production.

Instead, email **`connect@vineme.app`** with the subject `[SECURITY] <short summary>`.

To help us investigate quickly, please include:

- The affected area (`apps/web`, `apps/mobile`, `supabase/`, or CI workflows)
- Clear reproduction steps or a minimal proof of concept
- Expected impact and any suggested mitigation

**Never include real personal data** of church members, leaders, or test churches in a report. Reproduce issues locally with `supabase start` or strictly against your own test account.

### What to Expect

- **Acknowledgement:** Target within 2 business days (`_TODO: confirm SLA with team_`).
- **Triage & fix:** We will validate the report privately, coordinate on a fix, and notify you once it is resolved.
- **Disclosure:** Please keep details confidential until the fix has shipped to production (`main` and updated mobile releases, where relevant).

## Scope

### In Scope

- `apps/web` — Next.js website, API routes, and Clergy Dashboard
- `apps/mobile` — Expo / React Native mobile application
- `supabase/` — Postgres migrations, Row-Level Security (RLS) policies, `security_invoker` views, RPCs, and Edge Functions
- `.github/workflows/` — CI/CD and automation permissions

### Out of Scope

- Third-party platforms and SaaS providers (Supabase, Vercel, Expo, Sentry, ChurchSuite, SendGrid, Twilio) — report platform issues through their own security programmes
- Denial-of-service (DoS) or load testing against live infrastructure
- Social engineering, phishing, or physical attacks against team members or partner churches
- Accessing, modifying, or exfiltrating real church or member data

## Internal Security Documentation

- [Security, privacy and safeguarding overview](./docs/security/README.md)
- [Access, secrets, and GitHub Security tooling](./docs/security/access-and-secrets.md)
- [Contributor secret-handling rules](./CONTRIBUTING.md#secrets)
