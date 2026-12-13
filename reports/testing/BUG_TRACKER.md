# Bug tracker

Phase 3 added real browser regressions for local Auth callback and recovery, profile editing, follow state, and the text portfolio lifecycle. The hosted OAuth and schema issues in BUG-09 and BUG-11 remain open.

The local load fixture exposed a group count timeout with 100 visible groups. The candidate now resolves visible group IDs before aggregating membership. The [performance report](PERFORMANCE_REPORT.md#phase-3-local-api-and-browser-measurements) records the before-and-after outcome, and INT-14 verifies the group privacy boundaries through PostgREST.

| Phase 3 issue | Candidate remediation |
| --- | --- |
| Attachment failure could submit a message without its selected file. | Upload now succeeds before the message is inserted. A failed upload shows an alert and keeps the draft and file available for retry. |
| Failed report dismissals disappeared from the queue. | The admin UI removes a pending report only after PostgREST confirms the persisted dismissal. A failed request keeps the report visible and shows an alert. |

Priority ranges from P0 (critical) to P3 (low). Candidate fixes are verified in the listed local environment. The production deployment was unchanged.

| ID | Priority | Finding and root cause | Fix or release gap | Status |
| --- | --- | --- | --- | --- |
| BUG-01 | P0 | Baseline dependency audit reported 18 packages with findings, including 2 critical. | Updated pinned Next.js and its lint preset and applied compatible transitive updates. npm audit returned zero. | PASS |
| BUG-02 | P0 | Profile editing and administrative flags shared a direct write path. | Database guard plus a narrowly scoped moderation RPC. DB-01–DB-03 and DB-06 passed. Existing moderator assignments still need operational validation. | PASS |
| BUG-03 | P1 | The message attachment bucket was public. | Private Storage bucket, ownership and participant policies, signed URLs and legacy path compatibility. DB-09–DB-11 and DB-14 passed. Storage API verification pending. | PASS |
| BUG-04 | P1 | Archived posts remained under a permissive public read policy. | Added a restrictive database policy. DB-04, DB-05 and DB-07 passed. Archive media access still requires product policy. | PASS |
| BUG-05 | P1 | Cron applied authentication only when the secret was available and had a public-key fallback. | Mandatory auth and server key, generic client errors and explicit RPC grants where the legacy function exists. Five API checks and DB-08 passed. | PASS |
| BUG-06 | P1 | Group provisioning used two writes and repository membership policy did not enforce privacy and role together. | Atomic creator membership and scoped visibility/join policies. DB-15–DB-19 passed. Existing group role assignments and Storage visibility remain open. | PASS |
| BUG-07 | P1 | Hosted metadata lacked the count RPCs used by the UI and publication entries for direct messages and notifications. | Introduced scoped count RPCs and idempotent publication registration. DB-12–DB-14 passed. Live delivery and timing remain open. | PASS |
| BUG-08 | P2 | Sign-in labels lacked explicit control associations and errors lacked a live announcement. | Associated labels, added autocomplete and gave errors alert semantics. Browser accessibility and auth failure assertions passed. | PASS |
| BUG-09 | P1 | Supplied production alias serves a Vercel deployment-not-found response. | Discovered the active domain and verified five paths. Alias remains broken. | FAIL |
| BUG-10 | P1 | Scheduled cleanup depends on a missing hosted RPC, and the baseline implementation edits Storage metadata with SQL. | Server boundary fixed under BUG-05. Safe media deletion and durable recovery after partial cleanup remain open. | BLOCKED |
| BUG-11 | P1 | Repository and hosted schema differ, and preview isolation is unverified. | Collected schema and environment metadata. Schema reconciliation and isolated rollout required. | BLOCKED |
| BUG-12 | P1 | Existing ban flag does not enforce account restrictions across Auth and database access. | Moderation writes now use a protected RPC. Enforcement and session handling remain open. | BLOCKED |
| BUG-13 | P1 | Message, poll and notification mutation permissions and concurrent operations require a narrower server-side write contract. | Private attachment scope addressed separately. End-to-end authorization and races remain open. | BLOCKED |
| BUG-14 | P2 | Full lint baseline has over 200 errors across React hooks and existing TypeScript usage. | Added a CI lint job so errors remain visible. Source cleanup remains open. | FAIL |
| BUG-15 | P2 | Upload and media lifecycle coverage is incomplete across public content, group covers and resumes. | Per-bucket limits, content types, visibility and error recovery require isolated Storage verification. | BLOCKED |
| BUG-16 | P3 | README claims a license file and links to an outdated path for the baseline SQL. | Documentation mismatch recorded. | BLOCKED |
| BUG-17 | P2 | Active login route provided HSTS but lacked several common application security headers. | Candidate adds clickjacking, MIME sniffing and referrer headers. Local HTTP regression checks passed. | PASS |
| BUG-18 | P2 | Email signup always sent users to onboarding even when verification was pending. | Signup without a session now shows the confirmation step and requests the app callback. Tested against a synthetic response. | PASS |

## Phase 2

| Issue | Phase 2 status |
| --- | --- |
| BUG-09 | Canonical domain and source references verified. Old alias and live provider dashboards remain open. |
| BUG-10 | Candidate uses leased cleanup jobs and the actual Storage API. INT-12 verified recovery from an abandoned lease and no duplicate deletion. Hosted cron credentials and schedule verification remain open. |
| BUG-11 | Candidate migrations and the application restore were rehearsed locally. Hosted parity and isolated Vercel preview remain open. |
| BUG-12 | Candidate denies Data API and Storage access to restricted sessions, and signs users out in the app. Cross-device Auth token revocation remains open. |
| BUG-13 | Candidate scopes message updates, serializes votes and protects notification payloads. The isolated browser suite now covers two-account live text delivery and the stored read state. Attachment lifecycle, reconnects and broader anti-abuse coverage remain open. |
| BUG-14 | Zero ESLint errors. Image warnings remain visible with per-location justifications. |
| BUG-15 | Candidate has folder ownership, MIME and size limits, plus Storage tests. Legacy public group media, signature inspection and general orphan recovery remain open. |
| BUG-16 | README points to the checked-in migrations and makes no license claim. |
