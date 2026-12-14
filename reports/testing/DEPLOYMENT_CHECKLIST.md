# Deployment checklist

## Current release gates

- [x] Confirm the canonical Vercel domain, pinned deployment, and public smoke results.
- [x] Keep automatic Git deployments from `master` disabled.
- [x] Verify all 18 migration checksums and run the disposable schema and relevant Supabase integration tests.
- [x] Rehearse recovery of the synthetic migration 14 database, Auth and Storage snapshot and replay later versions in isolation.
- [x] Refresh hosted catalog evidence through read-only access.
- [x] Prepare the [isolated backend and Preview commands](../../docs/isolated-hosted-verification.md) and verify the local manifest and target guards.
- [ ] Review and sign the per-version reconciliation for the absent hosted ledger using an isolated restore.
- [ ] Provision a dedicated backend for authenticated hosted Preview. Confirm the Preview app uses only that backend.
- [ ] Verify live Google and GitHub consent, hosted SMTP delivery, exact app redirects, and scheduled cleanup credentials on the isolated backend.
- [ ] Rehearse hosted backup and restore, write protection, private message Storage cutover, Realtime publication and rollback compatibility.
- [ ] Obtain explicit production approval and execute the [production release runbook](../../docs/deployment.md#production-release-runbook).

The [final test report](FINAL_TEST_REPORT.md) and [coverage ledger](FEATURE_TEST_MATRIX.md#phase-3-coverage-ledger) track local coverage. Earlier draft PR and branch checks are recorded in Git history.

### Hosted Preview dependency

The last Vercel inventory showed the Supabase URL and anonymous-key entries shared across Production, Preview and Development, with no branch override. The Phase 4 management API recheck confirmed one Free organization with TechMon and FormSetu active. Cloudpilot is inactive, and resuming it would require a free active slot. No dedicated TechMon test backend is available in the connected organization. A collaborator with a spare Free slot may provide an isolated synthetic project they own, or the owner can supply an existing no-cost host for a dedicated self-hosted Supabase stack. [Vercel environment scopes](https://vercel.com/docs/environment-variables#preview-environment-variables) · [Supabase Free project limit](https://supabase.com/docs/guides/platform/billing-on-supabase#free-plan)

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
