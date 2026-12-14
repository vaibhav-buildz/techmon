import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test, before, after } from "node:test";
import { verifyMigrationManifest } from "../../scripts/migration-manifest.mjs";

const db = new PGlite();
const repository = new URL("../../", import.meta.url);
const readSql = async (path) => (await readFile(new URL(path, repository), "utf8")).replace(/^\uFEFF/, "");
const migrationFiles = async () => (await readdir(new URL("supabase/migrations/", repository)))
  .filter(filename => filename.endsWith(".sql")).sort();

async function bootstrap(database, baselineFile) {
  // Emulate the Supabase schemas and caller roles used by the policies under test.
  await database.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
    create function auth.role() returns name language sql stable as 'select current_user';
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (
      bucket_id text, name text, owner_id text,
      created_at timestamptz default now(), updated_at timestamptz default now()
    );
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage to authenticated, anon, service_role;
    grant select, insert, delete on storage.objects to authenticated, anon;
    grant select on storage.objects to service_role;
    alter default privileges grant select, insert, update, delete on tables to anon, authenticated, service_role;
    alter default privileges grant execute on functions to anon, authenticated, service_role;
    create publication supabase_realtime;
  `);

  const baseline = await readSql(`supabase/migrations/${baselineFile}`);
  // PGlite provides gen_random_uuid without the unused uuid-ossp extension.
  await database.exec(baseline.replace('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";', ""));
}

async function applyForward(database, migrations) {
  for (const migration of migrations) {
    await database.exec(await readSql(`supabase/migrations/${migration}`));
  }
}

before(async () => {
  await verifyMigrationManifest();
  const [baseline, ...migrations] = await migrationFiles();
  await bootstrap(db, baseline);
  await applyForward(db, migrations);
});

after(async () => db.close());

for (const [label, path] of [
  ["DB-01–DB-08 profile moderation, post archives and cleanup permissions", "profile-and-archive.sql"],
  ["DB-09–DB-14 private attachments and scoped aggregate functions", "message-and-counts.sql"],
  ["DB-15–DB-19 group visibility and memberships", "group-memberships.sql"],
  ["Message attachment ownership, grace period, references and cleanup leases", "message-attachment-cleanup.sql"],
]) {
  test(label, async () => {
    try {
      await db.exec(await readSql(`tests/database/${path}`));
    } finally {
      await db.exec("rollback");
    }
  });
}

test("forward migration preserves records on a modeled populated legacy schema", async () => {
  const legacy = new PGlite();
  try {
    const [baseline, ...migrations] = await migrationFiles();
    await bootstrap(legacy, baseline);
    await legacy.exec(await readSql("tests/database/legacy-baseline.sql"));
    await applyForward(legacy, migrations);
    await legacy.exec(`insert into auth.users (id, email) values
      ('80000000-0000-0000-0000-000000000008', 'legacy-new@example.test')`);
    const { rows } = await legacy.query(`
      select
        (select count(*)::int from auth.users) as users,
        (select count(*)::int from public.profiles where username in ('legacy_owner','legacy_viewer','legacy-new_8000')) as profiles,
        (select count(*)::int from public.messages where reply_to_id is not null and not deleted) as replies,
        (select count(*)::int from public.group_members where role='admin' and joined_at='2024-01-01'::timestamptz) as memberships,
        (select count(*)::int from public.story_views where viewed_at='2024-01-02'::timestamptz) as story_views,
        (select not public from storage.buckets where id='messages') as private_messages,
        (select count(*)::int from storage.buckets where id in ('groups','projects') and file_size_limit=52428800) as media_buckets,
        (select count(*)::int from pg_publication_tables where pubname='supabase_realtime' and tablename in ('messages','notifications')) as realtime`);
    assert.deepEqual(rows, [{ users: 3, profiles: 3, replies: 1, memberships: 1, story_views: 1, private_messages: true, media_buckets: 2, realtime: 2 }]);
  } finally {
    await legacy.close();
  }
});
