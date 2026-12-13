# Database audit

## Hosted catalog, read-only

The TechMon project reported healthy status. The catalog listed 25 public tables and RLS enabled on each. It listed five buckets, including resumes and messages. The repository baseline defines six buckets but omits resumes, which the profile editor uses. Hosted projects and groups buckets were absent from the returned inventory. The hosted database had `deleted` and `reply_to_id` on messages, which the consolidated baseline lacked. Other column and policy differences exist on profiles, posts and groups.

The catalog reported no public Realtime publication entries and no `cleanup_expired_stories`, `get_post_counts` or `get_group_member_counts` routines. Project environment metadata listed only the two public Supabase variables. The auth users catalog returned zero non-internal triggers. This establishes schema drift, with functional impact to be confirmed in a full isolated stack.

## Local verification

`npm run test:db` applies the baseline and all four candidate migrations to fresh embedded PostgreSQL with synthetic profiles and a stub Supabase role/schema layer. It checks DB-01–DB-19 covering the areas below.

- Ordinary profile writes, moderation permission enforcement and a successful scoped role update.
- Owner, moderator and other-reader post archive visibility.
- Legacy cleanup RPC execute permissions.
- Active and unsent message attachment visibility and compatibility with a legacy URL shape.
- Group and post counts and Realtime publication membership.
- Atomic creator membership, own public join and private group visibility.

The schema includes foreign keys and cascades across core tables, composite uniqueness constraints for relationship tables, and explicit indexes for common access paths. Constraint behavior, duplicate conversations under concurrent operations, cascade side effects beyond the tested fixtures, query plans, triggers against Supabase Auth, real WebSocket authorization and the Storage API were not comprehensively verified. Docker's Linux engine pipe was unavailable. Windows denied access to start the Docker service, so no isolated Supabase service stack ran.

No hosted migration, resets, data modifications or provider configuration changes were performed. Review the live schema diff, existing admin and group role provenance and installed Supabase version against the SQL before applying it. The candidate migration for message media requires coordinated rollout with the application. Existing public URLs can otherwise stop working when the bucket becomes private. Signed URLs grant temporary access until expiry.

## Phase 2

See the [SHA-256 migration manifest](MIGRATION_MANIFEST.md). Docker Desktop was stopped. Launching it restored the engine. Windows had reserved the first proposed ports, so the dedicated stack now uses 41420–41424 with project ID `techmon-readiness`.

The hosted read-only catalog listed 25 public tables, 43 foreign keys (42 cascades), 30 indexes and 74 RLS policies. Differences included missing application RPCs/publication entries, missing group/project buckets and a missing trending view, plus profile, group-membership and story-view fields. The candidate adds application objects and has been rehearsed against the local services. Hosted grants and policy equivalence remain pending.

A raw full local dump hit permission errors in managed Realtime functions and Vault. The application-scoped dump restored successfully into a new disposable database after excluding those managed schemas and precreating the Vault extension schema. The final snapshot restored 26 public tables and all 12 migration-history rows. The restored database contained the story-cleanup and poll routines. Hosted point-in-time recovery, underlying Storage bytes and managed service restoration remain separate release gates.

## Phase 3 catalog and recovery

Read-only catalog queries compared the disposable candidate to the hosted TechMon project. The hosted migration history was empty. The local stack records all 14 versions. Counts below describe metadata visible to the tools, and policy names alone do not establish semantic equivalence.

| Catalog | Local | Hosted | Material differences |
| --- | ---: | ---: | --- |
| Public tables | 26 | 25 | Hosted lacks `story_media_cleanup`. RLS was enabled on all visible public tables on both sides. |
| Public column entries | 182 | 159 | Hosted retains `group_members.joined_at`, `highlight_stories.added_at`, `posts.tags` and `story_views.viewed_at`. The candidate has extra columns for login history, notifications and migration compatibility. |
| Public indexes | 51 | 30 | Hosted lacks the candidate message-time index and the catalog entry named `idx_posts_created_at`. Compare equivalent index definitions before creating indexes on existing data. |
| Public and Storage policy entries | 130 | 91 | Candidate adds the active-account restrictions, group role boundaries and additional private Storage protections. Verify effective grants and definitions on an isolated clone. |
| Public routine names | 8 | 1 | The catalog lacks the candidate cleanup, voting and count helpers. |
| Non-internal Auth and public triggers visible in catalog | 6 | 0 | Verify existing account provisioning with the hosted owner before baseline adoption. |
| Public tables in `supabase_realtime` | 2 | 0 | Both stacks have the publication. Candidate includes messages and notifications. |

The local recovery rehearsal used a full database logical dump taken as `supabase_admin`, a separate role export without passwords, and an archive of the local Storage volume. A network-disabled PostgreSQL container running the same local image restored the dump with fail-fast error handling. It recovered 14 migrations, 26 public tables, the synthetic Auth account and verifiable password hash, its post, Storage metadata, two application routines, 130 policies and both Realtime publication entries. The archive restored the fixture object's bytes with the original SHA-256. Only synthetic data was used.

The restored database also served a real password login through a separate Auth process, and a separate Storage process returned the archived object over HTTP with the same SHA-256. The processes shared the recovered database's network namespace and had no published ports. The Storage rehearsal covered the application's file backend with optional vector features disabled. Realtime delivery from the restored copy and managed hosted recovery remain separate checks. The [migration and recovery sequence](../../docs/deployment.md#migration-and-recovery-sequence) records the hosted prerequisites.

## Migration 16 recovery recheck

On 13 December 2026, a second isolated PostgreSQL restore recovered the migration 14 backup, including the synthetic account, post, routines and Storage object bytes. Applying migrations 15 and 16 in order to the restored database retained the private message bucket and the messages and notifications Realtime publication entries. The group-count function remained security invoker with JIT disabled for that function. The SQL replay exercised the forward scripts. The fresh disposable Supabase stack independently recorded all 16 migrations.

The hosted read-only recheck confirmed the existing message reply and deletion fields, story view fields and group membership join timestamp. The visible notifications schema lacked `job_id`. The hosted catalog still showed an empty migration ledger, missing application routines and publication entries, and a public messages bucket. The Auth provisioning trigger was absent from the visible catalog. These differences require baseline and compatibility rehearsal on an isolated hosted copy before adoption. No production migration was applied.

Migration 17 adds a read policy for stories linked from their author's public highlights and an index for story-ID lookups. The disposable stack applied it on top of the original 16 and the Data API verified that anonymous and signed-in visitors cannot read an expired story before it is highlighted. Removing the highlight restores the story's author-only visibility. Hosted rehearsal and index build timing are still open.
