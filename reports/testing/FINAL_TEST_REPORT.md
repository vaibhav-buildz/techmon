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
