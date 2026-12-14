# Remediation report

| Milestone | Changes | Verification |
| --- | --- | --- |
| Cron boundary | Require the Vercel bearer secret and Supabase service role. Return generic backend errors. | Five route tests include denied requests, incomplete configuration, authorized success and backend failure. |
| Database access | Guard moderation flags, scope profile administration, archive reads and group memberships. Provision group creator membership transactionally. | Isolated SQL cases DB-01–DB-08 and DB-15–DB-19. |
| Messaging and database compatibility | Make the attachment bucket private with authorized signed URLs. Add scoped counts and publication entries. | Isolated SQL cases DB-09–DB-14. Full Storage and Realtime integration pending. |
| Dependencies and automation | Upgrade Next.js and its lint preset, apply compatible audit fixes, pin test tools, add isolated SQL tests and verification workflow. | Dependency audit, type checking, production build and SQL suite executed locally. |
| Public UI and deployment verification | Associate login and signup labels, announce errors, show pending email verification, add baseline HTTP headers and add browser and public smoke checks. | See [final results](FINAL_TEST_REPORT.md). |

The SQL changes are incremental and were exercised against the repository baseline. They were not applied to the hosted Supabase project. All data used for writes in verification was synthetic.

## Phase 2

Phase 2 restored disposable Supabase, added real Auth and data-service CI, switched scheduled cleanup to leased Storage API work, and protected account, messaging and media writes. React updates now separate query results from UI state. Strict TypeScript and the existing lint rules remain enabled. The [draft PR](https://github.com/vaibhav-buildz/techmon/pull/1) holds the verified milestones.

### Native image warnings

Phase 3 converted the six first-party SVG logos to Next.js Image with explicit dimensions. The 48 remaining warnings cover dynamic user images, browser-generated previews, or signed private media. Keep each warning visible until its source and loading policy are reviewed.

The mobile Create control now displays the same Post, Note and Story choices as the desktop control. The note workflow verifies mobile and desktop creation, reactions, comments, bookmarks, editing, archiving, restoration and deletion.

The attachment and moderation cases deliberately interrupt a local service request. Attachment sends preserve the draft after failed uploads and only proceed after Storage confirms success. Admins can retry failed dismissals because pending reports remain visible until the status update is confirmed.

| Location | Reason |
| --- | --- |
| `app/admin/page.tsx:436` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/admin/page.tsx:517` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/admin/page.tsx:526` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `app/groups/[id]/page.tsx:445` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `app/groups/[id]/page.tsx:630` | Preview uses a browser-generated object URL and stays local. |
| `app/groups/[id]/page.tsx:705` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/groups/[id]/page.tsx:750` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `app/groups/[id]/page.tsx:779` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/groups/page.tsx:308` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `app/messages/page.tsx:822` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/messages/page.tsx:885` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/messages/page.tsx:1123` | Preview uses a browser-generated object URL and stays local. |
| `app/profile/[username]/page.tsx:692` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/profile/[username]/page.tsx:962` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `app/profile/[username]/page.tsx:1159` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `app/profile/edit/page.tsx:304` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `components/CameraCaptureModal.tsx:694` | Preview uses a browser-generated object URL and stays local. |
| `components/CommentItem.tsx:81` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/CreateGroupModal.tsx:277` | Preview uses a browser-generated object URL and stays local. |
| `components/CreateHighlightModal.tsx:232` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `components/CreatePostModal.tsx:242` | Preview uses a browser-generated object URL and stays local. |
| `components/EditPostModal.tsx:148` | Preview uses a browser-generated object URL and stays local. |
| `components/FollowListModal.tsx:247` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/HighlightsRow.tsx:214` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `components/JobApplicantsModal.tsx:187` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/JobDetailModal.tsx:198` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/LikesModal.tsx:215` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/MessageAttachment.tsx:82` | Private signed attachment stays on its short-lived Storage URL. |
| `components/MiniProfileCard.tsx:61` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/NotificationsPanel.tsx:313` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/PostDetailView.tsx:402` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/PostDetailView.tsx:568` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/PostDetailView.tsx:591` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `components/PostGrid.tsx:306` | Preview uses a browser-generated object URL and stays local. |
| `components/ProjectDetailModal.tsx:61` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `components/ProjectDetailModal.tsx:120` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/ProjectModal.tsx:327` | Preview uses a browser-generated object URL and stays local. |
| `components/SaveToHighlightModal.tsx:190` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `components/SearchModal.tsx:134` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/SharePostModal.tsx:155` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/StoriesBar.tsx:239` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/StoriesBar.tsx:297` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/StoryViewer.tsx:251` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/StoryViewer.tsx:329` | User media uses runtime URLs and unknown dimensions with the existing responsive layout. |
| `components/SuggestedUsers.tsx:126` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/SwitchAccountModal.tsx:88` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/TopNavbar.tsx:118` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |
| `components/TopNavbar.tsx:262` | Avatar uses a dynamic user URL with the existing CSS dimensions and fallback. |

## Message attachment follow-up

Rejected file types and sizes are reported before upload. The composer keeps a draft until the message row is confirmed. Within an attachment draft, retries reuse the same object path and row ID, so recovery can recognize a committed send without creating a duplicate. Confirmed rejections and unsent attachments use the Storage API for deletion and retry failed deletions on reload or browser reconnect. Cleanup entries are stored in the originating browser. A browser or tab that disappears before a failure is classified can still leave an unreferenced object.
