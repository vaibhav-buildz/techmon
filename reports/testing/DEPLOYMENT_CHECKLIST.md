# Deployment checklist

- [x] Locate the connected GitHub repository, its default `master` branch and the Vercel production deployment.
- [x] Identify the working production domain and run read-only HTTPS smoke checks.
- [x] Check environment variable names. The current project inventory lacks `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY`.
- [x] Verify candidate build, dependency audit and targeted SQL regressions locally.
- [ ] Reconcile the live Supabase catalog with source-controlled migrations, including missing buckets, RPCs, auth trigger expectations and existing roles.
- [ ] Establish a disposable Supabase stack or separate TechMon test project. Confirm an isolated Vercel preview configuration before authenticated tests.
- [ ] Run signup, verification, password recovery, Google and GitHub OAuth, account switching and session revocation with disposable accounts.
- [ ] Verify Storage uploads, legacy private attachment playback, RLS in the actual PostgREST service, Realtime authorization, notifications, concurrency, and cascading deletion.
- [ ] Implement and verify safe story media cleanup. Configure server credentials on the isolated preview and validate scheduling outside a production mutation.
- [x] Pass public UI and candidate header checks across Chromium, Firefox and WebKit at two viewport sizes.
- [ ] Pass repository lint and authenticated data integration gates. Confirm runtime errors and finalize CSP.
- [ ] Prepare and rehearse rollback of application and database changes together. Reverting only the application would restore code that expects public message media and an older group creation flow.
- [ ] Confirm the intended production alias and OAuth redirect allowlists. Use the current domain as the baseline for public smoke tests.
- [ ] Promote only after verified preview results and rollback readiness. Run public-only smoke checks after promotion.

Vercel deployment history currently offers prior production rollback candidates. The database rollback procedure and the application-to-database compatibility window remain unverified.

## Phase 2

- [x] Restore the dedicated local stack and rehearse candidate migrations.
- [x] Restore an application-scoped backup into a separate disposable database.
- [x] Open [draft PR #1](https://github.com/vaibhav-buildz/techmon/pull/1) to `master`.
- [x] Clear all ESLint errors and document the image warnings.
- [ ] Provision a distinct hosted Preview backend and verify its resolved settings.
- [ ] Verify both OAuth providers, hosted email, cleanup credentials and rollback with disposable accounts.
- [ ] Complete the remaining authenticated UI workflows, reconcile hosted grants and policies, and verify Storage object recovery.
