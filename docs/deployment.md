# TechMon deployment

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
3. Record verification and review in the existing release PR. Follow the [deployment checklist](../reports/testing/DEPLOYMENT_CHECKLIST.md) and merge after CI, applicable reviews, and the documented release gates are complete.
4. After deployment, check the public routes and monitor Auth and the scheduled cleanup. If rolling back the application, confirm the previous deployment works with the current schema. Follow the rehearsed database recovery plan for schema or data problems.
