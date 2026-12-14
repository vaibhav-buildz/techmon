# Feature test matrix

Status applies to the stated expected result and environment. A tested feature has at least one executed behavior check. Static inspection, a build, and a successful HTTP HEAD do not verify authenticated workflows. The suite exercises targeted positive, permission and failure cases. Data sizes, loading and empty states, duplicate and concurrent operations, and retry behavior still require coverage for most stateful features.

| ID | Feature | Expected | Actual and remaining coverage | Status |
| --- | --- | --- | --- | --- |
| FT-01 | Landing page | Production home responds over HTTPS | Active domain returned 200 with HSTS. Content and personalization remain unverified. | PASS |
| FT-02 | Email sign-in | Enter credentials and recover from a failed request | Browser test recovered from an aborted request. Real sign-in and session expiry remain unverified. | PASS |
| FT-03 | Google OAuth | Use the correct provider and callback origin | Intercepted authorization kickoff passed. Provider completion and hosted allowlists remain unverified. | PASS |
| FT-04 | GitHub OAuth | Use the correct provider and callback origin | Intercepted authorization kickoff passed. Provider completion and hosted allowlists remain unverified. | PASS |
| FT-05 | Registration and verification | Prompt for email confirmation if the service returns no session | Browser test confirmed the message with a synthetic response. Real email delivery and verification remain unverified. | PASS |
| FT-06 | Password recovery and reset | Send recovery to the current reset page and show generic confirmation | Browser test checked a synthetic recovery request. Real mail delivery, token redemption and expiry remain unverified. | PASS |
| FT-07 | Onboarding | Create and validate a unique profile | Route and queries inspected. Hosted trigger differs from repository baseline. | BLOCKED |
| FT-08 | Sessions and account switcher | Restore and switch accounts without mixing data | Browser storage implementation inspected. Multi-account session lifecycle unverified. | BLOCKED |
| FT-09 | Profile and profile editing | Owners can edit their public profile | SQL owner headline edit passed. Browser profile forms, avatar and resume uploads remain unverified. | PASS |
| FT-10 | Portfolio projects | Create, view, edit and remove a project | Production bucket inventory differs from baseline. Project media behavior unverified. | BLOCKED |
| FT-11 | Text and note posts | Create, edit, delete and display content | Routes and modals inspected. Authenticated CRUD and limits unverified. | BLOCKED |
| FT-12 | Photo and video posts | Upload, render and remove supported media | Local browser coverage verifies PNG and WebM publishing, served bytes and object removal. The picker rejects SVG. WebKit video playback and full format and size-boundary coverage remain open. | PARTIAL |
| FT-13 | Code snippets | Render a language-specific snippet and copy it | Static inventory only. Rendering and Clipboard API unverified. | BLOCKED |
| FT-14 | Following and Explore feeds | Display correct sets with stable pagination | Disposable Supabase and six browser configurations verified page continuation, tied and missing timestamps, archived-post filtering, a concurrent insert and request retry. | PASS |
| FT-15 | Likes | Count likes by visible post | SQL post count passed. Toggle races and duplicate requests remain unverified. | PASS |
| FT-16 | Comments and replies | Create and remove threaded replies and comment reactions | Six local browser configurations verified nested replies, likes, owner-only controls and cascade deletion. | PASS |
| FT-17 | Reposts, quotes and sharing | Retain the original post and share to supported destinations | Share modal and reference schema inspected. Real interactions unverified. | BLOCKED |
| FT-18 | Bookmarks and collections | Save and organize with per-user privacy | Owner-scoped schema policies reviewed. Browser lifecycle unverified. | BLOCKED |
| FT-19 | Follow and unfollow | Update relationship and prevent duplicate follows | Uniqueness constraint inspected. Concurrency and notification behavior unverified. | BLOCKED |
| FT-20 | Stories and viewer analytics | Display current stories, record views and expire old stories | End-to-end expiration and upload lifecycle unverified. | BLOCKED |
| FT-21 | Camera and canvas | Capture media, annotate and handle denied permissions | Component inspected. Device permission, touch, camera and upload behavior unverified. | BLOCKED |
| FT-22 | Story highlights | Preserve and view selected stories past expiry | The author can create a highlight after expiry and a follower can open it. Local API checks verified visibility only while the author keeps the highlight. | PASS |
| FT-23 | Archive | Archive content and preserve owner access | Owner, unrelated reader and moderator cases passed in SQL. Post assets and restore flows remain unverified. | PASS |
| FT-24 | Direct messages | Private conversations deliver messages and read receipts | Realtime publication metadata test passed locally. WebSocket behavior remains unverified. | BLOCKED |
| FT-25 | Direct message attachments | Restrict attachments to authorized users | Embedded SQL checked recipient, stranger, active and unsent states, and legacy references. Storage service and signed URL playback remain unverified. | PASS |
| FT-26 | Message polls, replies, unsend and hide | Keep mutations consistent across participants | UI code inspected. Poll races, unsend retention and cross-device behavior remain unverified. | BLOCKED |
| FT-27 | Notifications and activity | Deliver updates only to their recipients | Local publication entries verified. Delivery, spoofing resistance and isolation unverified. | BLOCKED |
| FT-28 | Search and hashtags | Return relevant scoped results and handle empty searches | Queries and screens inspected. Debounce, result ordering, pagination and empty states unverified. | BLOCKED |
| FT-29 | Job board | Recruiters create jobs and applicants filter them | Forms and schema inspected. Lifecycle and external apply links unverified. | BLOCKED |
| FT-30 | Applications | Applicant and job poster can access the application | Schema inspected. Role and duplicate behavior unverified. | BLOCKED |
| FT-31 | Groups and private membership | Create groups atomically, join public groups and enforce privacy | Creator membership, public join, private visibility and membership permissions passed in embedded SQL. Group media and full moderation remain unverified. | PASS |
| FT-32 | Reporting and moderation queue | Submit reports and resolve them as a moderator | Local browser tests verified report creation, dismissal and reviewed-post deletion, including retry after failed writes. Broader report targets still need browser coverage. | PARTIAL |
| FT-33 | Platform administration | Authorize administration and preserve normal profile edits | Role checks and scoped moderation updates passed in SQL. Dashboard actions and ban enforcement remain unverified. | PASS |
| FT-34 | Settings and login activity | Show the correct account's data and protect sign-in history | Routes inspected. Settings and history isolation remain unverified. | BLOCKED |
| FT-35 | Account deletion | Delete the account if product supports it | No account-deletion flow discovered. | NOT APPLICABLE |
| FT-36 | Theme switching | Switch themes if product supports it | No user-facing theme selector discovered. | NOT APPLICABLE |
| FT-37 | Scheduled story cleanup | Require service credentials and report status safely | Five route cases and the baseline RPC privilege assertion passed locally. Production job and Storage lifecycle remain unverified. | PASS |
| FT-38 | Public routes and static assets | Public auth pages and favicon respond over HTTPS | 5/5 passed at current domain. 0/5 passed at the supplied alias. | PASS |

## Browser cases

Each Playwright case is configured for Chromium, Firefox and WebKit at 1440×900 and 390×844. The build uses a loopback Supabase URL. Auth failure uses a deliberately aborted browser request. These cases do not contact a live account, email provider or OAuth provider.

| Case | Expected |
| --- | --- |
| UI-01 | Login, signup and recovery navigation stays usable. |
| UI-02 | Failed sign-in request shows an alert and re-enables submission. |
| UI-03 | Labeled inputs participate in keyboard navigation and login fits the viewport. |

| UI-04 | Login and the favicon send the candidate security headers. |
| UI-05 | Google OAuth initiation selects Google and uses the app callback. |
| UI-06 | GitHub OAuth initiation selects GitHub and uses the app callback. |
| UI-07 | Signup without an immediate session asks the user to confirm the email. |
| UI-08 | Recovery requests use the reset route and show generic confirmation. |

See [execution counts](FINAL_TEST_REPORT.md) for the browser results and other cases.

## Phase 2

The Phase 1 entries above are a historical snapshot. Phase 2 adds isolated service checks for profile/archive access, private groups, Storage, Realtime, story cleanup, restrictions, polls, notifications, job applications, and social interactions. Real-browser cases cover sign-in and reload, banned-account sign-out, email confirmation, and password recovery. These cases add depth to FT-02, FT-05, FT-06, FT-08, FT-09, FT-11, FT-13, FT-15, FT-16, FT-18–20, FT-23–27, FT-29–31, FT-33 and FT-37. The full group workflows, provider completion and many remaining cases in the matrix still require complete browser coverage.

| ID | Additional browser evidence | Remaining coverage |
| --- | --- | --- |
| FT-24 | In the disposable stack, one user opens a conversation from another user's profile and sends text. The recipient sees it live and the database records it as read. The workflow passes in six browser and viewport configurations. | Other message types, reconnect behavior and hosted Preview verification. |

## Phase 3 coverage ledger

The original matrix is a historical snapshot. Use this ledger and the [current final test report](FINAL_TEST_REPORT.md) for coverage decisions. Hosted evidence is limited to public smoke and read-only metadata.

| Feature IDs | Current evidence | Remaining coverage |
| --- | --- | --- |
| FT-01, FT-38 | Public smoke and browser navigation on the canonical domain or loopback build, according to the respective suite. | Content and personalization. The deprecated alias remains outside the supported origin. |
| FT-02–FT-06 | Real local sign-in, confirmation, recovery, credential replacement and rejection of an invalid recovery link. An emulated OAuth denial redirects to sign-in and leaves profile editing protected in all six browser configurations. | Real provider consent, hosted email delivery and provider settings. |
| FT-03, FT-04 | Local browser checks intercept each provider's authorize request and send its simulated successful consent through a disposable local Auth redirect to the existing account. The simulated denial returns to sign-in. | Real Google and GitHub credentials, consent, and provider token exchange. |
| FT-07, FT-08 | Real local Auth provisions a profile. The fallback onboarding form rejects a taken username and creates the profile with an available username. Expiring a cached session with a valid refresh token produces a successful Auth renewal. Revoking the refresh token returns the browser to sign-in. Two accounts can switch without mixing profile edit controls. | Simultaneous multi-tab switching and a natural JWT-expiry soak. |
| FT-09, FT-10 | Two account sessions verify saving and viewing profile text. Browser text portfolio create, view, edit and delete passes. | Avatar, resume, project media and cross-account project writes. |
| FT-11, FT-12, FT-13 | The owner creates, edits and deletes a note and post deletion removes uploaded media. Two accounts verify PNG display, WebM playback in Chromium and Firefox, and H.264 MP4 playback in WebKit. All six browser configurations verify the code language and exact multiline snippet passed to the Clipboard API. | Remaining formats, size boundaries and OS-level clipboard permissions. |
| FT-14 | Authenticated Following and Explore load bounded pages. The browser regression verifies stable ordering, no duplicate items after a concurrent insert, retry, and Following scope. | Hosted smoke check after release. |
| FT-28 | Authenticated desktop and mobile tests verify empty profile search, lookup by `@username`, hashtag navigation and case normalization, exclusion of archived posts and empty hashtag results. | Large directory and feed ordering beyond fixture sizes. |
| FT-15, FT-16 | Two browser sessions verify nested replies through a reload, like and unlike a reply, and confirm that the comment author's deletion cascades through the entire thread. | Duplicate reaction requests and count display at scale. |
| FT-17, FT-18 | The browser saves and removes a bookmark, and the local API verifies saved collection isolation. | Repost, quote and share workflows, and custom collection management. |
| FT-19 | Two accounts verify follow persistence across reload and unfollow. The Data API check confirms concurrent duplicate follows create one relationship. | Browser notification delivery. |
| FT-20, FT-21, FT-22 | A browser publishes a story after simulated camera permission is denied, a follower views it, and expiration removes it from the feed. It remains playable from a profile highlight. Chromium also captures a synthetic live camera stream, adds text and publishes the result. Local cleanup preserves active and highlighted media. | Physical camera behavior, touch gestures and author-side viewer analytics. |
| FT-23 | Across all six configurations, archiving hides note and image-post routes from another account, and unarchiving restores access and renders the image. | Hosted verification of public-bucket behavior and the supported scope of archiving. |
| FT-24, FT-25 | Two browsers verify live text delivery and recovery after Realtime disconnect. Attachment coverage includes rejected and empty files, private documents, audio and video, draft preservation on failure, client retry, and scheduled cleanup of aged abandoned uploads. Local Storage verifies outsider denial, ownership, age and reference checks, concurrent claims and safe retries. | Physical capture and codec support, hosted cron and Storage verification, and inventory of objects outside the managed filename and owner format. |
| FT-26, FT-27 | Actual API verifies concurrent poll writes, protected notification payloads, and omission of private message inserts from a third account's Realtime stream. | Browser replies, vote, unsend, hide and notification reception. |
| FT-29, FT-30 | Two accounts verify browser job publishing, filtering, submission, applicant review, editing and deletion. Actual API verifies deduplication and the single poster notification. | External application links, application status management if implemented, and mobile stress or retry cases. |
| FT-31 | Embedded SQL and actual API verify role boundaries and count privacy. Browser verifies public and private creation, discovery and direct-link denial, public joining, and leaving. | Browser moderator removal, invitations if implemented, and cover lifecycle. |
| FT-32, FT-33 | The actual API verifies ban enforcement. Browser coverage includes restricted sign-in, admin-route authorization, dashboard ban and unban, report submission, dismissal and reviewed-post deletion. A failed content deletion or reviewed status write keeps the report pending for retry. | Other report targets, simultaneous moderators and audit trails. |
| FT-34 | Authenticated browsers verify refresh rejection, same-browser account switching and sign-in history isolation. The Data API verifies owner visibility and outsider filtering for login history. | Additional settings interactions. |
| FT-35, FT-36 | The audited UI has no corresponding feature. | None identified. |
| FT-37 | Local API and Storage verify leased cleanup, failed work recovery, and active-story preservation. | Isolated hosted scheduling and operational rollout. |
