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
