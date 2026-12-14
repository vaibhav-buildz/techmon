# Release readiness

**Production release is blocked.** The live deployment remains `f364650` and automatic deployments from `master` remain disabled. Local verification is tracked in the [final test report](FINAL_TEST_REPORT.md).

The autonomous local milestone uses the existing Docker stack, synthetic fixtures and the isolated production build. It does not require hosted resources or provider credentials. Simulated OAuth, local Mailpit and the modeled schema rehearsal provide local evidence only. Live-provider delivery and managed operational equivalence remain separate release decisions.

Read-only hosted catalog evidence is current. The release owner still needs a dedicated hosted Preview backend, a reviewed and rehearsed migration and recovery plan on that backend, and live OAuth and email verification. The [deployment checklist](DEPLOYMENT_CHECKLIST.md) and [production release runbook](../../docs/deployment.md#production-release-runbook) contain the current gates and operator procedure.

## Historical verification

### Merge gate recheck

On 13 December 2026, the candidate's disposable database had all 16 migrations applied. Read-only hosted metadata showed an empty migration history, no group-count, poll-voting, or story cleanup RPC, no story cleanup table, and neither messages nor notifications in the Realtime publication. The hosted message bucket was public. The isolated candidate had those database objects and used a private message bucket. Rehearse the hosted baseline adoption, forward migrations, attachment transition, and rollback before releasing the candidate.

Vercel's Supabase client settings share Production and Preview scope without a branch override. After the Vercel Git deployment rule skipped the guarded testing commit, [PR #1](https://github.com/vaibhav-buildz/techmon/pull/1) merged with regular merge commit `98acc72`. All 17 original commits through `cac7d7c` were verified on `master`, and the merged testing branch was deleted. Vercel reported zero deployments for the merge and all three existing domains still pointed to production commit `f364650`. The hosted migration and isolated Preview gates still apply to production promotion. [Vercel Git deployment configuration](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)

### Verification on master

Following and Explore use stable cursor pagination. The authenticated browser regression passed across the six desktop and mobile configurations. The 14-scenario local Supabase integration suite, unit tests, database tests, lint, type check and production build passed. Lint reported 48 existing image warnings. The dependency audit found zero vulnerabilities at moderate or higher, and five public smoke requests passed against the pinned release.

Migration 17 was applied to the isolated stack. The six browser configurations confirmed that a follower can open an expired story from its author's profile highlight even after the story leaves the feed. All 15 local Supabase integration scenarios passed, including the new visibility checks.

The post and moderation suites passed all 24 targeted browser executions. These include nested replies, reaction persistence, author-only deletion controls and retries for failed moderation writes. Six additional executions verified a simulated OAuth denial. The real local Auth and email workflows are separate from live provider consent. On the measured throttled mobile setup, Following had a median LCP of 4,132 ms and CLS of 0.141. See the [browser performance measurements](PERFORMANCE_REPORT.md#stable-feed-cursor).
