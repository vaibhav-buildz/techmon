# Isolated hosted verification

Use this procedure with a collaborator-owned Supabase project reserved for synthetic TechMon data. The connected Free organization already has two active projects and no Preview branch. A collaborator who already has a spare slot can supply a project through their own organization. Keep FormSetu and TechMon production outside the rehearsal. [Supabase Free Plan](https://supabase.com/docs/guides/platform/billing-on-supabase#free-plan)

## Connect the project

1. Have the collaborator create or designate an unused synthetic-only project, record its 20-character reference and confirm it is on a plan with no incremental cost. Invite the operator through the organization’s access controls, or have the collaborator run the CLI commands if they prefer to keep database access. Share the reference and Preview origin separately from credentials. Use the project dashboard or your approved secret manager for credentials.
2. Check out the verified revision of `master` with a clean working tree. Use Node 24 and Supabase CLI 3.6.0, then run `npm ci`. Sign in to the CLI using your account’s existing access. If using a scoped token, give it access only to the isolated project and the permissions needed for the specific command. The script specifies the project on every remote command and works without relinking the repository.
3. Set the following variables in an isolated operator shell. Remove them from the shell when finished.

| Variable | Value |
| --- | --- |
| `TECHMON_ISOLATED_PROJECT_REF`, `TECHMON_CONFIRM_ISOLATED_REF` | The collaborator’s isolated project reference, entered and confirmed against the project dashboard. |
| `TECHMON_SUPABASE_CLI` | Optional path to the CLI executable when it is outside PATH. |
| `SUPABASE_ACCESS_TOKEN` | Optional scoped token for noninteractive CLI authentication. Use a secret manager. |
| `SUPABASE_DB_PASSWORD` | Isolated database password if the CLI or access policy requires password authentication. Keep it in the operator's environment. |
| `TECHMON_TEST_ANON_KEY` | Isolated project publishable or anon key. |
| `TECHMON_TEST_SERVICE_KEY` | Isolated server-only service credential for fixtures and cleanup. |
| `TECHMON_RECOVERY_EMAIL`, `TECHMON_RECOVERY_PASSWORD` | Recovery-only synthetic identity such as `techmon-recovery-run1@example.test` and a dedicated random password of at least 20 characters. |

## Migrate and verify

Run these commands in order. Review the plan before confirming the apply.

```text
node scripts/isolated-backend.mjs plan
node scripts/isolated-backend.mjs apply
node scripts/isolated-backend.mjs verify
```

The script verifies the migration checksums, requires an unused application schema with empty Auth and Storage for bootstrap, and retains the CLI’s hosted confirmation. It refuses the known TechMon and FormSetu project references. The verification command compares all ledger versions and checks the private messages bucket, publication tables, count function, poll function, and cleanup function before running the real integration suite against the isolated API. This creates and removes synthetic accounts, exercises hosted private message Storage, Realtime, concurrent writes and the cleanup route handler. Run verification before adding manual fixtures. After any interrupted migration, inspect the live ledger and catalog before resuming. The bootstrap command intentionally stops on a partially migrated project. [Supabase local and hosted commands](https://supabase.com/docs/guides/local-development/local-and-hosted-projects)

## Recover a synthetic snapshot

1. After automated integration passes, run `node scripts/isolated-backend.mjs seed-recovery`. Record the printed user ID and object SHA-256 in the private rehearsal record. It creates a confirmed Auth identity, sets a profile field, and uploads a known PNG.
2. Stop Preview writers. Set `TECHMON_BACKUP_DIRECTORY` to a new directory on an encrypted operator volume outside the repository. Set `TECHMON_RECOVERY_USER_ID` and `TECHMON_RECOVERY_SHA256` to the values printed during seeding. Run `node scripts/isolated-backend.mjs backup`. It exports the isolated roles, schema, data, migration history and synthetic Storage bytes and records checksums. Review the output for any custom Auth or Storage DDL that your CLI or project version requires exporting separately. The exports contain synthetic Auth data and still need restricted access. [Supabase CLI backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
3. Restore to another explicitly approved isolated target, using `psql` with `ON_ERROR_STOP` and the provider’s restore order. Restore application grants, publication entries and custom Auth and Storage policies. Verify the files against the recorded digests before replaying them. If a second hosted target is unavailable, rehearse the logical restore on an isolated local stack and record that the hosted-to-hosted recovery gate remains open.
4. Set the project-reference variables and API keys for the restored hosted target. Set `TECHMON_RECOVERY_SOURCE_REF` to the source project reference and keep the original synthetic credentials, user ID, checksum and backup directory. Run `node scripts/isolated-backend.mjs restore-object` to restore the checksummed PNG through the Storage API as the synthetic owner. Then run `node scripts/isolated-backend.mjs verify-recovery` to verify the Auth identity, profile value, object bytes and candidate catalog independently. Keep the source snapshot and evidence until release approval. Remove synthetic fixtures from the isolated environments through approved account and Storage access after the exercise.

## Connect a protected Vercel Preview

Set the following values in **Preview** scope of a dedicated Preview-only project where available, or replace the Preview values in the existing project after checking that the production entries will remain untouched. Preserve the repository’s `master: false` production Git deployment guard. In the existing Vercel project, ensure no Preview value points to production.

| Preview variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<isolated-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Isolated publishable or anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Isolated service-role credential, server only |
| `CRON_SECRET` | Dedicated random Preview bearer secret, server only |

Use the protected environment-variable UI or `vercel env add <NAME> preview` with interactive input. From the verified revision run `vercel deploy` without a production flag. Confirm the linked project and deployment scope, existing production aliases, and the Preview browser request origin before signing in. Visit the cleanup route with no credential and expect 401. With the isolated credential, confirm the approved synthetic test cases and expected queue and Storage state. A manual Preview cleanup request verifies authorization and function behavior. Production scheduling requires its own approved check. [Vercel environment scopes](https://vercel.com/docs/environment-variables) · [Vercel CLI Preview](https://vercel.com/docs/projects/deploy-from-cli)

Set `TECHMON_PREVIEW_ORIGIN` to the unique HTTPS Preview deployment URL. If the linked Vercel project already provides an automation bypass secret, supply it as `VERCEL_AUTOMATION_BYPASS_SECRET` from the operator’s secret environment. Run `npx playwright install chromium` once and then `node scripts/isolated-preview-smoke.mjs`. The read-only browser probe checks Google and GitHub’s actual outbound destinations from the built Preview and intercepts the requests before provider sign-in. It sends the bypass header only to the selected Preview origin.

## Configure providers and email

- **Supabase Auth URL Configuration.** Set the Site URL to the protected Preview origin. Register the exact Preview URLs ending in `/auth/callback` and `/reset-password`. Use a stable permitted Preview origin so the redirect allowlist stays exact. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- **Google.** In the existing Google Cloud test setup, configure the OAuth consent screen, add designated test users, and create or use a Web application client dedicated to the rehearsal. Add `https://<isolated-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI. In the isolated Supabase project enable Google and enter that client ID and secret. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- **GitHub.** Use a dedicated test OAuth App with the Preview homepage URL and `https://<isolated-ref>.supabase.co/auth/v1/callback` as its authorization callback URL. Enable GitHub in isolated Supabase Auth and set the test client ID and secret. [Supabase GitHub setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)
- **SMTP.** Configure an existing no-cost relay or test mailbox service with a verified sender. Set sender address and name, host, port, user and password in isolated Supabase Auth. Disable link tracking for verification messages if the relay rewrites Auth links. Supabase’s built-in SMTP restricts recipients, so it cannot establish custom-provider delivery. [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

In fresh Preview sessions, complete and deny each OAuth consent, verify callback and profile routing, test signup confirmation and password reset through the designated inbox, and confirm session renewal and sign-out. Record outcomes without tokens or full verification URLs. These provider actions require real credentials and user consent. The isolated API test suite does not represent a provider run. Return to the [production release runbook](deployment.md#production-release-runbook) only after the rehearsal evidence and rollback plan are accepted.
