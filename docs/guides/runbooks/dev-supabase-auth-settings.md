# Dev Supabase auth settings (SMS, email, redirects)

> **Summary.** Supabase can't copy dashboard settings from one project to another, and it never shows secret values again once saved. Use this list to set up phone login, email and redirect URLs on the dev project (`iacvrqgbtfnqkfserxmo`) so they match production. Open each production page next to the dev one and copy across.

None of these settings live in the repo (`supabase/config.toml` only configures the local stack). Never paste the secret values into the repo, an issue or a chat: take them from the Twilio and SendGrid consoles and type them straight into the dashboard.

| # | Dashboard page | What to set on dev |
| --- | --- | --- |
| 1 | Auth → Sign In / Providers → **Phone** | Turn on, provider **Twilio**: Account SID, Message Service SID, Auth Token (Twilio console). Under **Test phone numbers and OTPs**, add the seed personas `447700900000`–`447700900006` with code `123456` (see [Dummy data](../dummy-data.md)) so logging in as them sends no real SMS. The box takes `number=code` pairs separated by commas, with no `+`: `447700900000=123456,447700900001=123456,…`. Add to any entries already there rather than replacing them. Set **Test OTPs valid until** well into the future, or the codes stop working on that date. Real numbers still get a real, paid SMS. _Done on dev 2026-12-17._ |
| 2 | Auth → Emails → **SMTP Settings** | Host `smtp.sendgrid.net`, port, username `apikey`, sender name and address as on production. Password: a **separate SendGrid API key for dev** with Mail Send permission only, so it can be revoked without touching production |
| 3 | Auth → Emails → **Templates** | Copy each template from production. Turn off SendGrid click tracking ([runbook](./sendgrid-click-tracking.md)) |
| 4 | Auth → **URL Configuration** | Site URL as on production, and copy every Redirect URL. At minimum `vineme://**` and `https://vineme.app/**`. If a redirect isn't on this list, Supabase falls back to the Site URL, which defaults to `http://localhost:3000` on a new project |
| 5 | Edge Functions → **Secrets** | `SENDGRID_API_KEY` (the dev key), `EXPORT_FROM_EMAIL`, `MISSING_SERVICE_FROM_EMAIL`, `MISSING_SERVICE_TO_EMAIL` (point this at a team member, not the real inbox). Leave the ChurchSuite secrets unset unless dev should talk to a real ChurchSuite account. Full list: [environment setup](../environment-setup.md) |

After changing step 4, request a **new** email: links already sent keep the old redirect. The email address is confirmed when the link is clicked, before the redirect, so an old link that opened `localhost` may still have worked.

_TODO: confirm all five are done on the dev project (started 7 Dec 2026)._
