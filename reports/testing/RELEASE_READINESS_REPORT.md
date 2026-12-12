# Release readiness

**NOT PRODUCTION READY**

The active Vercel domain passed five public smoke checks. The candidate builds locally. The dependency audit is clear, the scoped SQL tests pass and all 48 public browser checks passed. Production still runs the earlier commit.

Release gates remain open:

1. Reconcile live Supabase with checked-in SQL and validate the migrations against a disposable Supabase stack.
2. Complete authenticated functional and browser coverage, including OAuth, email delivery, Storage access, RLS through PostgREST and private Realtime traffic.
3. Resolve remaining security and data-lifecycle issues, including the absent cleanup RPC and server settings, proper object deletion, moderation enforcement and mutation scope.
4. Clear full lint errors and verify the workflow, preview isolation and rollback compatibility.
5. Resolve the supplied public alias or confirm the current production URL for clients and OAuth configuration.

The remediation branch can be reviewed and rerun locally. It should not be merged or promoted while these gates remain open.

## Phase 2

**NOT PRODUCTION READY.** The candidate clears local lint errors and runs against actual disposable Supabase services. The production release and hosted database remain unchanged. PR #1 remains a draft. Complete functional coverage, hosted Preview isolation, live OAuth, hosted schema/backup compatibility and the outstanding security and operational checks remain release gates.

The isolated browser suite now verifies live direct-message delivery between two signed-in users and the persisted read flag. All six authenticated scenarios passed across six browser and viewport configurations. The [deployment checklist](DEPLOYMENT_CHECKLIST.md#hosted-preview-dependency) records the shared Vercel settings and the dedicated backend required before hosted authentication or migration rehearsal.
