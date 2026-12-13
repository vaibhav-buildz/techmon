import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { test, before, after } from "node:test";

const db = new PGlite();
const repository = new URL("../../", import.meta.url);
const readSql = async (path) => (await readFile(new URL(path, repository), "utf8")).replace(/^\uFEFF/, "");

before(async () => {
  const files = (await readdir(new URL("supabase/migrations/", repository)))
    .filter(filename => filename.endsWith(".sql")).sort();
  const manifest = (await readSql("reports/testing/MIGRATION_MANIFEST.md")).replace(/\r\n/g, "\n");
  const entries = [...manifest.matchAll(/^\| (\d+) \| (\w+\.sql) \| ([a-f0-9]{64}) \|$/gm)];
  assert.deepEqual(entries.map(entry => entry[2]), files, "Ordered migration manifest must match the migration directory");
  for (const [index, [, order, name, checksum]] of entries.entries()) {
    assert.equal(Number(order), index + 1, `Unexpected manifest position for ${name}`);
    const sql = (await readSql(`supabase/migrations/${name}`)).replace(/\r\n/g, "\n");
    assert.equal(createHash("sha256").update(sql).digest("hex"), checksum, `Migration checksum changed: ${name}`);
  }

  // Emulate the Supabase schemas and caller roles used by the policies under test.
  await db.exec(`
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
    create table storage.objects (bucket_id text, name text, owner_id text);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage to authenticated, anon, service_role;
    grant select, insert, delete on storage.objects to authenticated, anon;
    alter default privileges grant select, insert, update, delete on tables to anon, authenticated, service_role;
    alter default privileges grant execute on functions to anon, authenticated, service_role;
    create publication supabase_realtime;
  `);

  const [baselineFile, ...migrations] = files;
  const baseline = await readSql(`supabase/migrations/${baselineFile}`);
  // PGlite provides gen_random_uuid without the unused uuid-ossp extension.
  await db.exec(baseline.replace('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";', ""));
  for (const migration of migrations) {
    await db.exec(await readSql(`supabase/migrations/${migration}`));
  }
});

after(async () => db.close());

for (const [label, path] of [
  ["DB-01–DB-08 profile moderation, post archives and cleanup permissions", "profile-and-archive.sql"],
  ["DB-09–DB-14 private attachments and scoped aggregate functions", "message-and-counts.sql"],
  ["DB-15–DB-19 group visibility and memberships", "group-memberships.sql"],
]) {
  test(label, async () => {
    try {
      await db.exec(await readSql(`tests/database/${path}`));
    } finally {
      await db.exec("rollback");
    }
  });
}
