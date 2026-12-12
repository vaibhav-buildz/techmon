# Architecture audit

Phase 3 used three distinct surfaces. The source Docker stack served authenticated tests on loopback, a second PostgreSQL container without network access validated restore integrity, and hosted TechMon was queried for metadata only. The [catalog comparison](DATABASE_AUDIT.md#phase-3-catalog-and-recovery) records the differences relevant to release.

Audit date: 12 December 2026, India Standard Time. Baseline: `f364650` on `master`.

TechMon runs on Next.js App Router, React, TypeScript and Tailwind. The browser uses Supabase Auth, PostgREST, Storage and Realtime directly. The scheduled story cleanup route is the single application-owned HTTP API found. Next.js compiles screens and public assets, and Vercel schedules the cleanup route. The Supabase service role belongs exclusively in the server runtime.

| Area | Source of behavior | Dependencies and gaps |
| --- | --- | --- |
| Authentication | `app/login`, `app/signup`, password routes, callback, onboarding, `lib/accountManager.ts` | OAuth dashboard settings and mail delivery remain unverified. The switcher stores session material in browser storage. |
| Social content | Landing page, feed, hashtag, post, archive, detail modals | Direct reads and writes make tables, RLS and Storage policies part of the application contract. No complete feed pagination contract was verified. |
| Community and careers | Profiles, projects, groups, jobs and applications | The app assumes schema, RPCs and Storage buckets beyond those consistently represented in the repository or production. |
| Private data and moderation | Messages, activity, login activity, reports, admin | Realtime and authorization depend on database policy and publication configuration. The ban control was verified as a profile flag only. |
| Operations | `vercel.json`, cron route, npm lockfile and verification workflow | Build downloads existing Google Fonts. Protected preview and production currently share Supabase environment key names. |

The repository contains one consolidated SQL baseline and four incremental remediation migrations. The baseline is a local starting point. It is not a dump of the hosted project. The production GitHub default branch is `master`; remote lookup found no `main`. The Vercel project reports Next.js with Node 24.x. Vercel deployment history showed three production deployments and identified `f364650` as the latest production build in the original inspection.

The active production domain is `techmon-beta.vercel.app`. The supplied `techmon-cpea.vercel.app` alias returned `DEPLOYMENT_NOT_FOUND`.

Local `.env.local` and Vercel project metadata showed `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` by name. `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` were absent from both inventories. Tests set loopback and synthetic values explicitly.

The repository provides an archive for posts. Account deletion and a user-facing theme switch were not found. The advertised release license link points to a file absent from the checkout. See [the feature matrix](FEATURE_TEST_MATRIX.md) for reviewed and unverified runtime flows.

## Phase 2

Phase 2 restores a dedicated Supabase CLI stack containing PostgreSQL 17, Auth, PostgREST, Storage, Realtime and Mailpit. CI provisions the same stack independently. Account synchronization runs outside the Auth notification callback. Story cleanup claims durable jobs and calls the Storage API. Job application notification creation is part of the database transaction.
