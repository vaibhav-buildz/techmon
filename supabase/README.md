# TechMon local Supabase

Use Supabase CLI 3.6.0 and Docker. The project ID is `techmon-readiness`. The Data API uses port 41421, PostgreSQL uses 41422, and Mailpit uses 41424. These settings keep the stack separate from other projects.

Download the images and apply the migrations by running `supabase start -x edge-runtime,imgproxy,postgres-meta,supavisor` from the repository root. Run `supabase migration up` from the same directory after adding a migration to the local stack. CLI 3.6.0 targets the local stack by default. The authentication and storage tests require the local anonymous and service role keys from `supabase status -o env`. Supply them in the process environment as `TECHMON_TEST_ANON_KEY` and `TECHMON_TEST_SERVICE_KEY`, then run `npm run test:integration`. The test refuses a non-local API URL and deletes its synthetic accounts and objects.

The first migration bootstraps an empty TechMon database. Hosted schema changes require a separate compatibility review before marking the historical baseline as applied. Local startup does not apply migrations to any hosted project.

Run `npm run test:db` to verify the ordered migration manifest, policy checks, and the modeled populated legacy schema. The legacy test creates its own embedded database and inserts synthetic records before replaying the forward migrations. See the [local recovery and rollback evidence](../reports/testing/DATABASE_AUDIT.md#autonomous-local-migration-and-rollback-rehearsal) for the separate Docker restore rehearsal.
