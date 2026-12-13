# TechMon deployment

## Source integration and production releases

Vercel Git deployments from `master` are disabled in `vercel.json` while the release gates are open. The rule was verified before and after merging PR #1. GitHub Actions runs verification with read-only repository permissions and a disposable Supabase instance. Production migration and promotion are separate operations in the release runbook below. [Vercel Git deployment configuration](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)

TechMon runs on Vercel with Supabase Auth, Postgres, Storage, and Realtime. The [public demo](https://techmon-beta.vercel.app/) shows the current production release. The [release-readiness report](../reports/testing/RELEASE_READINESS_REPORT.md) records gates for the remediation candidate.

## Configure environments

Use separate Supabase projects for Vercel Preview and Production. Set these variables for each Vercel environment using its corresponding Supabase project.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL used by the browser and cleanup handler. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser client key for that project. Row-level security controls data access. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only credential for the story cleanup route. |
| `CRON_SECRET` | Server-only bearer secret Vercel supplies to the scheduled cleanup request. |

Use a Vercel Preview deployment with isolated data to verify the resolved backend before running authenticated checks. Create a new deployment after changing environment variables. [Vercel environment variables](https://vercel.com/docs/environment-variables) · [Vercel cron security](https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs)

Set each Supabase Auth Site URL to the corresponding app origin and allow the exact app URLs used for `/auth/callback` and `/reset-password`. When enabling GitHub or Google login, set the provider callback to the corresponding Supabase Auth callback URL shown in that project's provider settings. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## Rehearse and release

1. Start with the [local Supabase setup](../supabase/README.md). On an isolated hosted project, verify migration order and run sign-in, recovery, private Storage, Realtime, and story cleanup checks with synthetic data.
2. For an existing database, review the hosted schema and migration history before deciding how to reconcile the baseline. Rehearse the migration against a representative database and verify a recovery path before changing production. [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
3. Record verification and review in the existing PR. Merge source after CI, applicable reviews, and verification of the Git deployment guard. Complete the [deployment checklist](../reports/testing/DEPLOYMENT_CHECKLIST.md) and release gates before an authorized production promotion.
4. After deployment, check the public routes and monitor Auth and the scheduled cleanup. If rolling back the application, confirm the previous deployment works with the current schema. Follow the rehearsed database recovery plan for schema or data problems.

## Migration and recovery sequence

1. Keep the current production deployment pinned while reviewing the [ordered migration manifest](../reports/testing/MIGRATION_MANIFEST.md) against the [hosted catalog differences](../reports/testing/DATABASE_AUDIT.md#phase-3-catalog-and-recovery). If production's migration history is empty, review and record baseline adoption separately. Rehearse the reviewed forward-only sequence on an isolated copy before adopting a baseline or changing production.
2. Take an application database backup, including Auth records, grants, policies, routines, and migration history. Export Storage object bytes separately. Use a maintenance window or a consistent backup boundary for both. Record the database recovery timestamp, deployed commit, environment names, checksums, and bucket object counts. Store credentials in the service's secret manager.
3. Restore the backup into a separate instance on a compatible PostgreSQL and Supabase version. Verify a disposable account can sign in, test one owner/outsider policy pair, and download a restored object through Storage. Rehearse the ordered migrations, including the message index's table lock window. Compare row counts, Auth behavior, grants, Realtime publication entries, and old and new application compatibility.
4. After release approval, capture the production backup and use the rehearsed database and application cutover order. Making the messages bucket private changes attachment access for the pinned release, which uses public URLs. Give migration 3 and the signed-URL app release a coordinated maintenance window or rehearse a compatible application bridge first. Test legacy public URL rows, new object paths and rejected outsider access before restoring normal traffic. Check read-only smoke, Auth, private Realtime delivery, and cleanup. Stop the rollout on failed invariants.
5. If only the application fails, roll back to the recorded Vercel deployment after checking its compatibility with the migrated schema. If data or schema recovery is needed, pause further writes through an approved maintenance procedure, restore to a separate target, verify the application and corresponding Storage snapshot, reconcile writes since the recovery point, and cut over only after approval. Avoid restoring a database snapshot over the only existing copy.

## Live provider verification

1. Use a disposable Supabase backend and a dedicated test app origin. Configure the exact `/auth/callback` and `/reset-password` allowlist entries. For each provider, use test app credentials in Supabase and copy the backend callback URL shown in the provider settings into the provider's allowed redirect configuration.
2. For Google, add the disposable identity to the OAuth application's test users if the consent screen is in testing. For GitHub, use a dedicated OAuth app and a disposable authorized identity. Keep provider client secrets server-side.
3. Open a fresh browser context for each provider. Complete consent, confirm the callback arrives at the test app, verify profile or onboarding routing, reload, sign out, and verify protected routes return to sign-in. Repeat while denying consent and confirm the browser creates no new session. Inspect the browser's request origins before each test to confirm it uses the isolated backend.
4. Record initiation, callback, session establishment, and failure handling separately. A local magic-link callback and an intercepted provider initiation verify parts of this flow. Live Google and GitHub completion require the provider-managed test credentials and identities.

[Google configuration](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [GitHub configuration](https://supabase.com/docs/guides/auth/social-sign-in/auth-github) · [Supabase restore guidance](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
