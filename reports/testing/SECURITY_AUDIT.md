# Security audit

Message attachment validation now checks the browser-reported media type and size before uploading. Document bytes use an octet-stream content type and the recipient downloads them through a short-lived signed URL. Browser validation does not inspect file contents. The existing private bucket and row policies remain the authorization boundary. Cleanup uses the uploader's authenticated Storage client and queues a retry in the originating browser after a confirmed rejection or unsend.

The review used source inspection, read-only hosted catalog checks, dependency audit and defensive regressions with synthetic records in embedded PostgreSQL. Production probes were confined to ordinary public HTTPS requests. Private account contents were outside the verification scope.

| Area | Evidence | Status |
| --- | --- | --- |
| Data access and privilege management | Defensive regression assertions passed for profile moderation, archived posts, group access and attachment ownership and visibility. | PASS locally |
| HTTP cron controls | Configurations with missing credentials fail closed. Authorized success and database-error response were exercised through a mocked backend. | PASS locally |
| Dependency advisories | 18 findings at baseline, including 2 critical. Patched dependency tree reported 0. | PASS locally |
| Production HTTPS | The active domain returned HSTS on the five smoke paths. | PASS |
| Auth, OAuth, session lifecycle | App source shows browser-managed sessions and multiple cached accounts. Provider redirects, token invalidation, session separation and abuse prevention require isolated integration coverage. | BLOCKED |
| User data and admin operations | Hosted RLS was enabled on public tables. Effective permissions, role provenance, bans and moderation error handling require verification. | BLOCKED |
| Storage and upload abuse | Message policies are covered in embedded SQL. Storage service checks, public asset cleanup, content boundaries, expiration and orphan handling remain open. | BLOCKED |
| Realtime and notifications | Publication entries are tested locally. Subscriber authorization, cross-account delivery, mutation boundaries and event spoofing need end-to-end tests. | BLOCKED |
| XSS, injection, CSRF, SSRF and redirects | Reviewed rendering, client queries and the sole custom HTTP route at source level. External links, full content rendering and network boundaries require focused security regression coverage. | BLOCKED |
| CORS, CSP, headers and rate limits | HSTS verified on the hosted domain. Candidate tests verified frame, MIME sniffing and referrer controls. CSP, CORS and abuse controls still require verification. | BLOCKED |

The hosted project uses public and server-side keys for different purposes. Build and test configuration uses only synthetic values. Provider credentials, environment values and user records were excluded from artifacts.

The cleanup migration limits RPC permissions where the routine already exists. A replacement needs to use the Storage API for object deletion and define retry behavior. [Supabase Storage deletion documentation](https://supabase.com/docs/guides/storage/management/delete-objects)

## Phase 2

Phase 2 ran authenticated tests against real local services for profile/archive RLS, private Storage, account restrictions and private conversation delivery. Database write controls now scope receipts and unsend, serialize concurrent poll votes and restrict notification actors. Job notification creation is transactional. Hosted policy equivalence, OAuth provider completion, cross-device revocation and remaining abuse cases stay open.

Phase 3 exercised a real local Auth callback and recovery rejection, verified old credentials fail after recovery, and revoked a real refresh token while simulating expiry in the browser's cached session metadata. The protected edit route redirected to sign-in after the real refresh was rejected. Hosted provider completion, normal JWT lifetime, access-token revocation semantics, and cross-device behavior require separate evidence.

Local Realtime delivered a private insert to the participant and a separate control insert to the third account. The third account observed no insert from the private conversation and could not read the protected row through PostgREST. The group count regression also verifies privacy when a client supplies a mixed batch of group IDs.

The browser tests additionally reject a normal user's admin page access, submit a report, and preserve its pending status after an interrupted admin request. The attachment test verifies a failed upload creates no message row, a participant can render a retried attachment via Storage, and sender unsend removes the object.
