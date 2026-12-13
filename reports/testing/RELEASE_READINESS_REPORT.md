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

## Phase 3

**NOT PRODUCTION READY.** The local backup recovered the database through migration 14, role metadata and Storage object bytes. Separate Auth and Storage processes validated a password login and object download from that restored copy. Hosted read-only metadata still differs from the candidate in migration history, policies, routines and Realtime publication membership. Full feature workflows, hosted service recovery, OAuth completion, provider email and isolated Preview remain open. See the [coverage ledger](FEATURE_TEST_MATRIX.md#phase-3-coverage-ledger) and the [migration and recovery sequence](../../docs/deployment.md#migration-and-recovery-sequence).

Local coverage now includes retrying a failed attachment upload, preserving a pending report after a failed administrative request, the job application lifecycle, same-browser account switching and story publication, viewing and expiry. The full local run and two separately verified additions cover 18 unique workflows and 108 desktop and mobile executions. Remaining local coverage includes media variants, highlights, threaded replies, feed pagination, and broader moderation actions.

## Merge gate recheck

On 13 December 2026, the candidate's disposable database had all 16 migrations applied. Read-only hosted metadata showed an empty migration history, no group-count, poll-voting, or story cleanup RPC, no story cleanup table, and neither messages nor notifications in the Realtime publication. The hosted message bucket was public. The isolated candidate had those database objects and used a private message bucket. Rehearse the hosted baseline adoption, forward migrations, attachment transition, and rollback before releasing the candidate.

Vercel's Supabase client settings share Production and Preview scope without a branch override. After the Vercel Git deployment rule skipped the guarded testing commit, [PR #1](https://github.com/vaibhav-buildz/techmon/pull/1) merged with regular merge commit `98acc72`. All 17 original commits through `cac7d7c` were verified on `master`, and the merged testing branch was deleted. Vercel reported zero deployments for the merge and all three existing domains still pointed to production commit `f364650`. The hosted migration and isolated Preview gates still apply to production promotion. [Vercel Git deployment configuration](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)

## Verification on master

Following and Explore use stable cursor pagination. The authenticated browser regression passed across the six desktop and mobile configurations. The 14-scenario local Supabase integration suite, unit tests, database tests, lint, type check and production build passed. Lint reported 48 existing image warnings. The dependency audit found zero vulnerabilities at moderate or higher, and five public smoke requests passed against the pinned release.

Migration 17 was applied to the isolated stack. The six browser configurations confirmed that a follower can open an expired story from its author's profile highlight even after the story leaves the feed. All 15 local Supabase integration scenarios passed, including the new visibility checks.

The post and moderation suites passed all 24 targeted browser executions. These include nested replies, reaction persistence, author-only deletion controls and retries for failed moderation writes. Six additional executions verified a simulated OAuth denial. The real local Auth and email workflows are separate from live provider consent. On the measured throttled mobile setup, Following had a median LCP of 4,132 ms and CLS of 0.141. See the [browser performance measurements](PERFORMANCE_REPORT.md#stable-feed-cursor).
