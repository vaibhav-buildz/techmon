# Final test report

Audit date: 12 December 2026, IST. Candidate branch: `testing/production-readiness`. Production baseline: `f364650`.

| Check | Result |
| --- | --- |
| Node API cases | 5 passed |
| Embedded PostgreSQL | 19 case IDs across 3 SQL test groups passed |
| TypeScript | Passed |
| Production build with synthetic settings | Passed |
| npm dependency audit | Passed, 0 findings |
| ESLint | Failed, 211 errors and 113 warnings |
| Public smoke on the active Vercel domain | 5 passed |
| Public smoke on the supplied URL | 5 failed with 404 `DEPLOYMENT_NOT_FOUND` |
| Chromium, Firefox and WebKit | 48 passed across three browser engines and two viewport sizes, 8 cases per project |
| Hosted Supabase catalog | Metadata reviewed, no hosted mutation |
| Authenticated Supabase integration | Blocked by lack of a running disposable Supabase stack |
| GitHub Actions and isolated preview | Workflow committed. Authenticated preview verification and rollback rehearsal remain blocked. |

The matrix tracks 38 feature groups. 14 feature groups had an executed check that passed in its stated scope, 22 were blocked, and 2 were not applicable. State-dependent feature flows need dedicated backend fixtures and run-specific production permissions. Route reachability is counted only where the stated feature check concerns HTTP reachability.

The final case count is **82 executed, 77 passed, 5 failed and 0 skipped**. This total counts SQL fixture case IDs and browser-project instances. The five failures came from the supplied production alias. The lint command result is tracked separately from case totals. A recent 30-minute Vercel runtime error/fatal query returned no grouped records for the production deployment. Its retention window does not establish overall runtime health.

The tracker contains 18 issue groups, including 10 candidate fixes verified in their stated local scope and 8 open groups. Group status describes the evidence listed in the tracker. Candidate changes do not alter the existing production release. See [performance evidence](PERFORMANCE_REPORT.md), [release gates](RELEASE_READINESS_REPORT.md) and [the verification matrix](FEATURE_TEST_MATRIX.md).

## Phase 2 final local run

| Check | Unique scenarios | Executions | Result |
| --- | ---: | ---: | --- |
| Node cron/API checks | 6 | 6 | Passed |
| Embedded PostgreSQL case IDs | 19 | 19 | Passed |
| Actual local Supabase service scenarios | 12 | 12 | Passed |
| Public Playwright workflows | 8 | 48 | Passed in Chromium, Firefox and WebKit at two viewport sizes |
| Authenticated Playwright workflows | 4 | 24 | Passed in the same six configurations |
| Canonical production HTTPS smoke | 5 | 5 | Passed |
| Total | 54 | 114 | 114 passed, 0 failed, 0 skipped |

These totals use the final successful local runs and exclude earlier failing attempts. The authenticated Windows browser run logged a libuv shutdown assertion after reporting all cases passed. The command exited successfully. GitHub Actions provides a Linux check.

ESLint reported 0 errors and 54 individually documented image warnings. TypeScript, the build and npm audit passed. The application database restore reproduced 26 tables, all 12 migration-history entries and the story-cleanup and poll routines. Production still serves the earlier commit `f364650`. The PR remains in draft. Complete hosted Preview isolation, live OAuth, hosted database rollout and full feature coverage remain open.

## Group membership removal milestone

- The candidate adds a forward migration for group membership removal. A member can leave, moderators can remove ordinary members, and other administrators cannot remove the group creator. The UI updates its membership display after the database confirms a deletion.
- All 13 isolated Supabase integration scenarios passed, including INT-13 for private membership and role boundaries. The new authenticated browser scenario passed in six Chromium, Firefox and WebKit configurations. TypeScript, the production build, embedded SQL tests and lint passed. Lint retains 54 documented image warnings.
- Vercel's two latest production records were sourced from `master`. The migration and browser checks ran against the disposable local project. Hosted Preview isolation and the earlier release gates remain open.

## Direct messaging milestone

- Two disposable users signed in from separate browser contexts. The sender started the conversation from the recipient's profile and sent a text message using the accessible Send message button. The recipient saw it without reloading, and the local Data API confirmed the persisted read flag.
- The direct-message workflow is one unique scenario with six successful executions across desktop and mobile Chromium, Firefox and WebKit. It covers live text delivery and the stored read state. Attachment lifecycle, live notification latency and hosted Realtime are still separate checks.
- The full authenticated browser rerun passed all 36 executions across six unique scenarios. This count includes the six messaging executions above. All 13 Supabase integrations, six Node tests and 19 embedded SQL case IDs passed. The build and TypeScript checks passed, and lint returned zero errors with 54 documented warnings.

### Message index migration

The disposable database applied migration `20261212164021` and the resulting B-tree definition matched the measured query plan. All 14 normalized migration checksums matched the manifest. The 13 integration scenarios and six messaging browser instances passed again after the migration. These are reruns of the scenarios above. See the [query-plan comparison](PERFORMANCE_REPORT.md#direct-message-query-plans).

## Phase 3 Auth, profile and recovery milestone

- Eleven unique authenticated workflows passed in six Chromium, Firefox and WebKit configurations, for 66 executions. Five added scenarios cover local Auth callback, invalid recovery, refresh rejection after revocation, cross-account profile and follow state, and portfolio lifecycle. The existing recovery test also verifies old credentials fail and the replacement password succeeds.
- Production build, TypeScript, six Node tests and all 19 embedded SQL cases passed. ESLint returned zero errors and 48 documented dynamic-image warnings after switching six first-party logos to Image.
- The offline restore recovered all 14 migration records, a synthetic Auth account and verified password hash, its post, Storage metadata and matching object bytes. See [catalog and recovery](DATABASE_AUDIT.md#phase-3-catalog-and-recovery) for method and scope.

### Phase 3 candidate verification

| Check | Unique scenarios or case IDs | Executions | Result |
| --- | ---: | ---: | --- |
| Public Playwright | 8 | 48 | Passed on three browsers and two viewport sizes against an unused, intercepted synthetic API origin. |
| Authenticated Playwright | 16 | 96 | Passed across the same configurations, including note, group, job application, attachment retry and moderation workflows. |
| Actual local Supabase integrations | 14 | 14 | Passed, including mixed public/private group counts and private Realtime subscription isolation with a control message. |
| Node tests | 6 | 6 | Passed. |
| Embedded PostgreSQL | 19 | 19 | Passed across three SQL groups. |
| Canonical production public smoke | 5 | 5 | Passed. |

The latest figures replace their earlier Phase 3 equivalents. Production build and TypeScript passed. npm audit reported zero findings. Lint reported zero errors and 48 warnings, with each warning mapped to a current source location. All 15 migration checksum entries matched. Real Auth sign-in and a Storage HTTP download passed against the separate restored database through migration 14. Migration 15 passed on the source test stack. Production still serves `f364650`.

An earlier Linux WebKit-mobile run timed out while waiting for a specific browser refresh request. The stale-session test now verifies the revoked token directly against local Auth and checks browser redirection after expiring the cached session immediately before initialization.

### Account switching and story milestone

Two additional authenticated scenarios each passed in all six browser configurations. One uses the account switcher to add a second account, returns to the first account, and verifies ownership controls on both profiles. The other publishes an image story through the browser, verifies the follower's recorded view and image rendering, then checks that the expired story is absent after reloading. Expiry was set on the isolated fixture to avoid waiting 24 hours. Together with the previous full run, this covers 18 unique authenticated workflows and 108 executions. The additional cases were run separately, and earlier spot checks are excluded from the count.

### Group-count concurrency follow-up

The group directory regression reproduced the database timeout on the restarted local stack under concurrent browser load. Migration 16 passed three targeted retries and the full 14-scenario integration suite during browser activity. The same regression continued to verify exact public counts and hide private groups from outsiders. See the [performance report](PERFORMANCE_REPORT.md#phase-3-local-api-and-browser-measurements).

## Default-branch verification, 14 December 2026

Application revision `adbdf62` passed 138 authenticated and 48 public Playwright executions across Chromium, Firefox and WebKit at two viewport sizes. All 15 integration scenarios passed against the disposable Supabase stack. They cover signed access for new and legacy private message attachments, Realtime delivery, concurrent polling and story cleanup that preserves highlighted media. TypeScript, the production build, unit and embedded database tests passed. The dependency audit reported zero vulnerabilities. Lint reported zero errors and 48 image warnings. [GitHub Actions run](https://github.com/vaibhav-buildz/techmon/actions/runs/49153222872)

The media test verified PNG and WebM upload and removal in all six configurations. Chromium and Firefox confirmed the intrinsic video dimensions. WebKit confirmed the video element source and the bytes served by Storage. WebKit playback remains unverified.

Five public smoke requests passed against the pinned production release `f364650`. The [database audit](DATABASE_AUDIT.md#hosted-migration-disposition) records the 17-migration local rehearsal and the read-only hosted findings. Live provider completion, hosted email, isolated hosted Preview and managed recovery remain open.

## Phase 4 verification

- Feed, stories and media passed 18 targeted browser executions. The H.264 MP4 fixture advanced the playhead in desktop and mobile WebKit. Chromium and Firefox played WebM. The media test now waits for confirmed database deletion before checking the second browser and Storage. All six media cases passed with that synchronization.
- Profile search and successful local Auth renewal passed 12 targeted executions. The browser expires cached session metadata and verifies a successful refresh request from actual local Auth. This covers the renewal path without claiming a natural token-expiry soak or production provider verification.
- Local Supabase integration passed all 15 scenarios. All 17 migration checksums matched and the embedded database suite now verifies the manifest before applying SQL. The [hosted disposition](DATABASE_AUDIT.md#hosted-migration-disposition) includes fresh read-only catalog evidence and the offline replay.
- Lint reported zero errors and 28 image warnings. Fixed-size avatars use direct image URLs with explicit dimensions. Some signed media, previews and images with intrinsic layouts still use native elements. The [mobile feed comparison](PERFORMANCE_REPORT.md#phase-4-mobile-feed-comparison) records the LCP and CLS improvements and the INP tradeoff.

## Final release preparation

Thirty-six targeted browser executions passed for hashtag routing and archived-result exclusion, moderation dashboard ban and unban, login history isolation, archive and restore of a media post, manual onboarding with a duplicate username, and code snippet copy using an intercepted Clipboard API. The local API check also verified that two concurrent follow writes produce one relationship and that other accounts cannot read login history. Lint reported zero errors and 20 image warnings after converting eight fixed-size thumbnails, avatars and previews. Variable-dimension and signed media remain on their existing rendering paths.

All 17 migration checksums and the isolated target guards passed locally. The [hosted verification procedure](../../docs/isolated-hosted-verification.md) now covers validated migration planning and bootstrap, integration, Preview callback probing, synthetic backup, restore verification and provider setup. Hosted commands require the isolated project and its authorized credentials. The [latest performance comparison](PERFORMANCE_REPORT.md#final-local-performance-check) records experiments that were reverted because the baseline measured better.

## Autonomous local verification

- A production-mode build against loopback Supabase passed the targeted browser regressions. Message send rejection preserves the draft and removes the optimistic preview. The test retries, drops the recipient's WebSocket, inserts a second synthetic message during the interruption and verifies that the reopened subscription catches it up exactly once and marks it read.
- The camera tests cover simulated permission denial with upload fallback, a named camera dialog, pixel capture from a synthetic stream, text editing and story upload. Physical cameras and hardware-specific touch gestures are outside this fixture.
- Intercepted Google and GitHub authorize requests complete via disposable local magic links. Together with Mailpit confirmation and recovery, local sign-in, renewal and revocation, these cover the app and local Auth behavior. Provider consent and provider token exchange remain simulations.
- Local Storage accepted a 5 MiB avatar fixture and rejected one byte over the limit. Lint reported zero errors and 13 warnings after moving seven fixed-layout covers and thumbnails to direct, sized Image components. Remaining warnings cover media that retains its existing sizing or direct rendering behavior.
- The embedded SQL suite verifies selected legacy schema differences before applying the forward migrations. Two independent Docker restores exercised forward replay and pre-upgrade rollback with matching synthetic Storage bytes. See the [database audit](DATABASE_AUDIT.md#autonomous-local-migration-and-rollback-rehearsal).
- An axe-core scan of the isolated production build at 390 px and 1,440 px found contrast issues on sign-in and sign-up. The revised colors cleared the scanned WCAG A and AA rules on both pages at both widths. The landing and recovery routes had no violations in the same ruleset. None of the four routes overflowed horizontally. The scan covers those pages and rules.

## Message attachment and accessibility follow-up

- Local browser checks cover a signed document download, WebM or MP4 video metadata, WAV audio metadata, unsupported and empty files, a 320 px attachment composer, and recovery from an upload interruption, message rejection, failed cleanup and lost send response. The unit test verifies the attachment validator at 50 MiB and one byte above it.
- The open attachment menu and conversation passed the configured axe-core WCAG A and AA rules at 320 and 1,440 px with no horizontal overflow. The fixes named icon-only links, gave the conversation history a keyboard focus target and increased contrast for muted text.
- Ten image lint warnings remain after converting three fixed-layout previews and profile images. Signed or variably sized media retain direct native rendering.
- Physical-device testing, live OAuth, hosted SMTP and production database compatibility require separate verification. See the [release gates](RELEASE_READINESS_REPORT.md) and the [mobile feed measurements](PERFORMANCE_REPORT.md#mobile-feed-follow-up).

## Server-side attachment orphan cleanup

Migration 18 adds a 24-hour grace period, owner and message reference checks, per-path transaction locks and retryable cleanup leases. Local PostgreSQL and Supabase Storage tests use synthetic files to verify that concurrent workers claim each orphan once, that upload and message locks defer deletion, and that valid, recent and ownership-mismatched objects survive. The authenticated cron removes abandoned files and retries successfully when a prior attempt deleted Storage bytes without recording completion. Authenticated application users cannot claim cleanup or reuse a collected path.

The local Docker test is opt-in with `TECHMON_TEST_LOCAL_ORPHANS=1`. Run `node --test tests/integration/message-attachment-cleanup.test.mjs` with the existing isolated stack's loopback URL and test keys. The [deployment runbook](../../docs/deployment.md#message-attachment-cleanup) covers the scheduled job and operational limits.
