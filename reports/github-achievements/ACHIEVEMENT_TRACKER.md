# GitHub achievement tracker

Account [vaibhav-buildz](https://github.com/vaibhav-buildz?tab=achievements) · Verified 12 December 2026, IST.

GitHub awards achievements automatically and does not publish exact eligibility criteria. Numerical thresholds are community observations, ordered by base, Bronze, Silver, and Gold when applicable. A badge is verified as earned only when it is visible on the profile. [GitHub profile reference](https://docs.github.com/en/account-and-profile/reference/profile-reference) · [Community achievement thresholds](https://github.com/gamikapunsisi/github-achievements)

| Achievement or badge | Current status | Eligibility and progress | Remaining or manual action |
| --- | --- | --- | --- |
| Pull Shark | **Bronze verified** | Reported thresholds are 2, 16, 128, and 1,024 authored PRs that merge. GitHub search returned 16 public merged PRs. | On that count, 112 to Silver and 1,008 to Gold. Follow normal development and verification. [Public merged PRs](https://github.com/pulls?q=is%3Apr+is%3Amerged+is%3Apublic+author%3Avaibhav-buildz) |
| Quickdraw | **Earned, verified** | Community guides report closing an issue or PR within five minutes of opening. | Complete. |
| Pair Extraordinaire | Absent from public profile | A merged PR containing a genuinely co-authored commit. Reported thresholds are 1, 10, 24, and 48. No qualifying merges verified in this audit. | First observed threshold is one qualifying merge. Another developer must materially contribute and provide a GitHub-associated email they choose for attribution. [Co-author guide](https://docs.github.com/en/pull-requests/how-tos/commit-changes/creating-a-commit-with-multiple-authors) |
| Galaxy Brain | Absent from public profile | Accepted answers in eligible project Q&A Discussions. Reported thresholds are 2, 8, 16, and 32. Zero accepted answers recorded in this tracker. GitHub search by thread author does not establish the account-wide accepted-comment count. | Two verified accepted answers to establish the first milestone from this baseline. Approve each draft before posting. The discussion author or an eligible maintainer marks the answer. [GitHub Community eligibility exception](https://github.com/orgs/community/discussions/18645) |
| Starstruck | Absent from public profile | Stars on one repository the account created. Reported thresholds are 16, 128, 512, and 4,096. TechMon has 0 stars. The account's 20 listed repositories also had 0 each at audit time. | 16 genuine stars on TechMon to reach the first reported threshold there. [TechMon](https://github.com/vaibhav-buildz/techmon) |
| YOLO | Absent from public profile | Community guides describe one PR merged without review. | Follow the existing review and release process. |
| Public Sponsor | Absent from public profile, 0 sponsorships returned by the signed-in API | Publicly sponsor through GitHub Sponsors. | If you choose to sponsor a maintainer you depend on, select a tier and public visibility, review the billing, and confirm the payment yourself. [GitHub Sponsors guide](https://docs.github.com/en/sponsors/sponsoring-open-source-contributors/sponsoring-an-open-source-contributor-through-github) |
| GitHub Pro | Badge absent from public profile, billing status unverified | Active GitHub Pro on the personal account. | Check Settings → Billing and licensing → Licensing and confirm any paid upgrade yourself. [Upgrade guide](https://docs.github.com/en/billing/how-tos/manage-plan-and-licenses/upgrade-plan) |
| Developer Program Member | Signed-in GitHub API reports no membership | Maintain an integration in development or production using the GitHub API and provide a support email. TechMon uses Supabase Auth for GitHub sign-in. No separate qualifying integration was verified. | If you maintain an eligible integration, use the registration link and supply its support email. [GitHub Developer Program](https://docs.github.com/en/integrations/concepts/github-developer-program) |
| Security Bug Bounty Hunter | Signed-in GitHub API reports no badge | GitHub recognizes qualifying reports through its bug bounty program. | Review official scope and rules. Submit a genuine in-scope finding privately through the designated program. GitHub evaluates eligibility. [GitHub Bug Bounty](https://bounty.github.com/) |
| Security advisory credit | Absent from public profile | Recognition for an accepted contribution to the GitHub Advisory Database. Repository security advisories can also display credits granted by their creators. | Submit a factual advisory correction for curator review, or accept an applicable credit invitation from an advisory creator. [Advisory submission and review](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/fix-reported-vulnerabilities/edit-advisory-database) · [Repository advisory credits](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/fix-reported-vulnerabilities/create-repository-advisory) |

Arctic Code Vault Contributor and Mars 2020 Helicopter Mission recognize historical events. GitHub disabled the experimental Heart On Your Sleeve and Open Sourcerer achievements. [Achievement catalog](https://conroy1988.github.io/Achievements/docs/achievement-index.html) · [GitHub staff notice](https://github.com/orgs/community/discussions/190746)

## TechMon workflow

- [PR #1](https://github.com/vaibhav-buildz/techmon/pull/1) is the existing draft from `testing/production-readiness` to `master`. It adds zero merged-PR credit while open. At the audit baseline, build and browser verification passed, while lint and the Realtime portion of integration verification failed. Verify the [release gates](../testing/RELEASE_READINESS_REPORT.md) before marking the PR ready or merging. [Baseline CI](https://github.com/vaibhav-buildz/techmon/actions/runs/48972926004)
- Keep related work on the existing PR. Record the PR URL and merged date after GitHub confirms the merge, then recheck the profile for any tier change.
- A contributor could implement a Storage failure-recovery test or pair on the hosted migration rollback rehearsal. Credit the contributor on the commits they helped write. Check attribution on the merged commit if the PR is squash-merged.
- The README now points to the live demo, a screenshot, the reproducible local setup and the deployment guide. Use the existing architecture and verification reports when updating release notes. [Repository](https://github.com/vaibhav-buildz/techmon)

## Discussion tracking

| Discussion | Status | Next milestone |
| --- | --- | --- |
| [Supabase #34254, orphaned Storage objects](https://github.com/orgs/supabase/discussions/34254) | Open and unanswered at audit time. A draft on preventing orphaned story uploads is held locally for approval. | If posted after approval, record the comment URL and check whether GitHub marks it as the answer. [Support reply](https://github.com/supabase/supabase/discussions/34254#discussioncomment-17611835) |
| [Supabase #41329, sign-in hangs despite creating a session](https://github.com/orgs/supabase/discussions/41329) | Open and unanswered. An existing reply already covers the upstream fix. | Revisit only if TechMon produces new, version-specific evidence that helps the author. |

Accepted answers recorded in this workflow: **0**.
