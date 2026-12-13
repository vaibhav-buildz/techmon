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

### Hosted Preview dependency

The visible Vercel Supabase URL and anonymous-key entries are shared across Production, Preview and Development. Neither has a branch override. The connected Supabase Free organization has two active projects, Techmon and FormSetu, and no dedicated TechMon test backend. Supabase allows two active Free projects. [Vercel environment scopes](https://vercel.com/docs/environment-variables#preview-environment-variables) · [Supabase Free project limit](https://supabase.com/docs/guides/platform/billing-on-supabase#free-plan)

1. Identify an approved, dedicated hosted Supabase project for TechMon Preview. Confirm billing before provisioning any paid capacity.
2. Apply the reviewed migration manifest on that project, seed synthetic fixtures, and configure test OAuth providers, callback URLs and email delivery there.
3. Configure the isolated project's URL, anonymous key and cleanup credentials in Vercel Preview scope. Confirm the Production entries keep their current values before deploying. Use a manual Vercel CLI Preview from the verified source revision and check that the browser and cleanup route resolve the isolated project before running authenticated tests. [Vercel Preview environments](https://vercel.com/docs/deployments/environments#preview-environment-pre-production)
4. Rehearse the application/database recovery sequence on the isolated project. Use the production deployment ID and commit before and after the rehearsal to confirm the live deployment stayed in place.

### Phase 3 infrastructure options

- **Available now:** Docker locally and GitHub Actions. Both run TechMon's actual Supabase service stack with synthetic fixtures. They are suitable for isolated integration tests and repeatable browser runs.
- **Managed Free limit:** The two-project cap applies across all organizations where the account is an owner or administrator. Creating another Free organization under this account does not add capacity. [Supabase Free Plan](https://supabase.com/docs/guides/platform/billing-on-supabase#free-plan)
- **Temporary hosted browser rehearsal:** A personal GitHub Codespace can run the disposable stack within its included compute and storage allowance if the account has quota and billable usage is disabled. Keep the application and API port forwarding private and verify Realtime through the forwarded setup. It can cover browser and service integration while active. Stable public callback URLs and unattended Vercel Preview access still need a dedicated backend. No Codespace was provisioned. [GitHub Codespaces billing](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces) · [Private forwarded ports](https://docs.github.com/en/codespaces/reference/security-in-github-codespaces)
- **Potential free hosted option:** Self-host Supabase Docker on a dedicated Oracle Cloud Always Free Ampere A1 VM if a tenancy has capacity. Oracle lists the equivalent of two OCPUs and 12 GB RAM, which meets Supabase's documented minimum for Docker. Verify regional capacity, disk allowance, container architecture support, TLS, network restrictions, and idle reclaim before relying on it. No account or resources were provisioned. [Oracle Always Free limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Supabase Docker sizing](https://supabase.com/docs/guides/self-hosting/docker)
- A hosted PostgreSQL database alone cannot validate TechMon's Supabase Auth, Storage or Realtime contracts. Keep authenticated Vercel Preview tests blocked until they resolve to a dedicated backend.

The [provider verification procedure](../../docs/deployment.md#live-provider-verification) separates local callback checks from real Google and GitHub consent.

The local recovery rehearsal passed a password login and a byte-for-byte Storage download against separate service processes attached to the restored database. Hosted credentials, managed backup recovery, and Realtime from the restored instance remain unverified.
