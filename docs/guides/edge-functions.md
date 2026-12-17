# Edge Functions

> **Summary.** Edge Functions are Deno handlers in `supabase/functions/<name>/index.ts`, configured in `supabase/config.toml`. Use one whenever code needs the service role key or a third-party secret. The catalogue of existing functions is in [architecture/backend.md](../architecture/backend.md#edge-functions).

```mermaid
flowchart LR
  W["✍️ Write function"] --> L["💻 functions serve<br/>locally"]
  L --> PR["🔀 PR"]
  PR -->|"merge"| D["Dev project<br/>(automatic)"]
  D -->|"by hand, before release"| P["Production"]
```

## Adding a function

1. Create `supabase/functions/<name>/index.ts` and `deno.json` (copy an existing function such as `mark-user-vulnerable`).
2. Start the file with a **header comment** that says what it does, who calls it (app, trigger or cron), how it authenticates, and which secrets it reads. That comment is the detailed reference.
3. Add a `[functions.<name>]` block to `supabase/config.toml` and set `verify_jwt` on purpose. If it's `false`, add a comment explaining how the function authenticates instead (e.g. a webhook secret).
4. Put shared helpers in `supabase/functions/_shared/`.
5. Derive `church_id` from the caller's profile. Never trust it from the request body.
6. Update the Edge Functions table in `architecture/backend.md` (and `integrations.md` if it calls an external service).
7. Put tests next to the code as `*.test.ts` and run them with `deno test --allow-read --allow-env` from the function's folder. `supabase-check` runs them in CI.

## Running locally

Secrets each function needs, and how to get local values: [environment-setup.md](./environment-setup.md#edge-functions).

```bash
supabase start
supabase functions serve <name>   # loads supabase/functions/.env by default (copy it from .env.example)
docker compose up churchsuite mocks                                  # ChurchSuite mock on :8030
```

## Deploying

- **Dev project (`iacvrqgbtfnqkfserxmo`):** deployed by CI. The `Supabase Deploy` workflow runs `supabase functions deploy` (every function) on each merge to `dev` that touches `supabase/`.
- **Production (`knwlfuysipixbwuzvyen`):** deployed by hand, one function at a time: `supabase functions deploy <name> --project-ref knwlfuysipixbwuzvyen`. Never deploy `dev-impersonate-user` to production. _TODO: confirm production's deployed functions match the repo, then add them to the `deploy-production` job in `.github/workflows/release.yml`._

Note: `push-notify` is deployed under the name `push-notify-2` (see `config.toml`).
