# Contributing to TechMon

Start with the [README](README.md), the [architecture audit](reports/testing/ARCHITECTURE_AUDIT.md), and the [verification matrix](reports/testing/FEATURE_TEST_MATRIX.md). Use Node.js 24 and `npm ci` to install the locked dependencies. Follow the [local Supabase guide](supabase/README.md) for changes that touch authentication, database policies, Storage, or Realtime.

## Submitting a change

1. Describe the user-facing problem and the behavior your change should preserve.
2. Run the relevant lint, TypeScript, API, database, and browser checks. Attach the actual results and explain which external services or scenarios you could not verify.
3. Use disposable accounts and synthetic data in development and screenshots. Report security-sensitive issues privately if the repository offers private vulnerability reporting.
4. Keep related changes in one PR and reuse its branch for follow-up fixes. Mark work as a draft when review, CI, or release gates are still open.
5. Credit genuine collaborators after getting the GitHub-associated email address they want to use. [GitHub co-author instructions](https://docs.github.com/en/pull-requests/how-tos/commit-changes/creating-a-commit-with-multiple-authors)

TechMon’s [live site](https://techmon-beta.vercel.app/) is available for viewing. Run write-heavy tests against the disposable local stack.
