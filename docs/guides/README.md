# Guides

> **Summary.** Task-focused how-tos. Each guide answers "how do I…?" with steps you can follow. For background and reasoning, see `../architecture/` and `../decisions/`.

| Guide | Use it to… |
| --- | --- |
| [How we work](./how-we-work.md) | The life of a change, from setup and issue to PR, preview and release. Start here |
| [Team workflow](./team-workflow.md) | Filing issues, `VineMe 3.0` board triage, Slack/Sentry, and AI agents |
| [Deployment and releases](./deployment.md) | Web (Vercel), mobile (EAS), Supabase branching, and safe preview QA |
| [Test a PR on your phone](./test-a-pr-on-your-phone.md) | Scan a PR's QR code and try it in VineMe (Dev) |
| [Run the app from your laptop](./run-the-app-from-your-laptop.md) | Load your local code into VineMe (Dev) by cable, over Wi-Fi or on iOS, and fix "connection reset" |
| [Design to code](./design-system.md) | Take a design change from a design tool into `DESIGN.md` and the apps |
| [Mobile dev app and PR previews](./mobile-dev-app.md) | Install VineMe (Dev), try a PR by QR code, TestFlight testers, fix build errors |
| [Environment setup](./environment-setup.md) | Every env var and secret, per environment, and local setup from scratch |
| [Database migrations](./database-migrations.md) | Change schema, RLS, views, RPCs or cron |
| [Dummy data](./dummy-data.md) | Test accounts and the generated seed data |
| [Edge Functions](./edge-functions.md) | Add, run, test and deploy a function |
| [Testing](./testing/README.md) | Run and write mobile tests |
| [Cross-platform testing](./testing/cross-platform.md) | Test on iOS, Android and web |
| [Admin features testing](./testing/admin-features.md) | Test church admin flows |
| [Universal / App Links](./universal-links.md) | Maintain `.well-known` host files |
| [Email verification hosting](./email-verification-hosting.md) | Host email verification pages |
| [Font setup](./font-setup.md) | Figtree font setup |
| **Runbooks** | |
| [Manage church admins](./runbooks/manage-church-admins.md) | Add or remove a church admin (keeping `church_admins` and `users.roles` in step) |
| [SendGrid click-tracking URLs](./runbooks/sendgrid-click-tracking.md) | Fix rewritten links in auth emails |
| [Dev Supabase auth settings](./runbooks/dev-supabase-auth-settings.md) | Copy SMS, email and redirect settings from production to the dev project |

Guides moved from the old flat `docs/` folder haven't all been re-verified. If you follow one and it's wrong, fix it.
