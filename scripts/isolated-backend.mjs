import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { isolatedTarget } from "./isolated-target.mjs";
import { verifyMigrationManifest } from "./migration-manifest.mjs";

const mode = process.argv[2];
const cli = process.env.TECHMON_SUPABASE_CLI || "supabase";
const fixtureHeadline = "TechMon isolated recovery fixture v1";
const repository = fileURLToPath(new URL("../", import.meta.url));
const digest = (buffer) => createHash("sha256").update(buffer).digest("hex");

function run(file, args, options = {}) {
  const result = spawnSync(file, args, { encoding: "utf8", timeout: 300_000, ...options });
  if (result.status !== 0) throw new Error(`${args[0]} failed. Check the tool's configuration and permissions.`);
  return result.stdout;
}

function query(ref, sql) {
  const result = run(cli, ["db", "query", `--remote=${ref}`, "--read-only", sql]);
  const row = JSON.parse(result).rows[0];
  assert.ok(row, "No database catalog result");
  return row;
}

function checkMigrationState(ref, expected) {
  const state = query(ref, `select
    to_regclass('supabase_migrations.schema_migrations') is not null as has_ledger,
    (select count(*)::int from pg_tables where schemaname='public') as public_tables,
    (select count(*)::int from auth.users) as users,
    (select count(*)::int from storage.objects) as objects,
    (select count(*)::int from storage.buckets) as buckets`);
  const versions = state.has_ledger
    ? query(ref, "select coalesce(json_agg(version order by version), '[]'::json) as versions from supabase_migrations.schema_migrations").versions
    : [];
  assert.deepEqual(versions, expected, "Unexpected hosted migration history. Stop and review the catalog.");
  if (!expected.length) assert.deepEqual([state.public_tables, state.users, state.objects, state.buckets], [0, 0, 0, 0], "Bootstrap requires an unused project");
  return state;
}

function checkCatalog(ref, versions) {
  const state = checkMigrationState(ref, versions);
  const result = query(ref, `select
    (select not public from storage.buckets where id='messages') as private_messages,
    (select array_agg(tablename order by tablename) from pg_publication_tables
      where pubname='supabase_realtime' and schemaname='public' and tablename in ('messages','notifications')) as realtime,
    to_regprocedure('public.get_group_member_counts(uuid[])') is not null as group_counts,
    to_regprocedure('public.vote_on_message(uuid,integer)') is not null as voting,
    to_regprocedure('public.claim_story_cleanup(text)') is not null as story_cleanup`);
  assert.deepEqual(result, { private_messages: true, realtime: ["messages", "notifications"], group_counts: true, voting: true, story_cleanup: true });
  return state;
}

function requireValue(name) {
  assert.ok(process.env[name], `Set ${name} through the operator's secret environment`);
  return process.env[name];
}

function data(result) {
  if (result.error) throw new Error("The isolated Auth, database or Storage operation failed");
  return result.data;
}

async function recoveryFixture(mode, target) {
  const email = requireValue("TECHMON_RECOVERY_EMAIL");
  assert.match(email, /^techmon-recovery-[a-z0-9-]+@example\.test$/);
  const password = requireValue("TECHMON_RECOVERY_PASSWORD");
  assert.ok(password.length >= 20, "Use a dedicated synthetic password");
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const api = createClient(target.origin, requireValue("TECHMON_TEST_ANON_KEY"), options);
  if (mode === "seed-recovery") {
    const admin = createClient(target.origin, requireValue("TECHMON_TEST_SERVICE_KEY"), options);
    const { user } = data(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
    try {
      const signedIn = data(await api.auth.signInWithPassword({ email, password }));
      assert.equal(signedIn.user.id, user.id);
      // Supply valid image bytes because the avatar bucket enforces MIME types.
      const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlLgAAAAASUVORK5CYII=", "base64");
      data(await api.storage.from("avatars").upload(`${user.id}/recovery.png`, image, { contentType: "image/png" }));
      data(await api.from("profiles").update({ headline: fixtureHeadline }).eq("id", user.id).select("id").single());
      console.log(`Recovery account ID: ${user.id}`);
      console.log(`Recovery object SHA-256: ${digest(image)}`);
    } catch (error) {
      await admin.storage.from("avatars").remove([`${user.id}/recovery.png`]);
      await admin.auth.admin.deleteUser(user.id);
      throw error;
    }
  } else {
    if (mode !== "backup") {
      const source = requireValue("TECHMON_RECOVERY_SOURCE_REF");
      assert.notEqual(target.ref, source, "Restore verification requires a separate project");
    }
    const { user } = data(await api.auth.signInWithPassword({ email, password }));
    assert.equal(user.id, requireValue("TECHMON_RECOVERY_USER_ID"));
    const profile = data(await api.from("profiles").select("headline").eq("id", user.id).single());
    assert.equal(profile.headline, fixtureHeadline);
    const bucket = api.storage.from("avatars");
    const objectName = `${user.id}/recovery.png`;
    const checksum = requireValue("TECHMON_RECOVERY_SHA256");
    assert.match(checksum, /^[a-f0-9]{64}$/);
    if (mode === "restore-object") {
      const contents = await readFile(join(backupDirectory(), "recovery.png"));
      assert.equal(digest(contents), checksum, "Saved recovery object checksum mismatch");
      data(await bucket.upload(objectName, contents, { contentType: "image/png", upsert: true }));
    }
    const object = data(await bucket.download(objectName));
    const bytes = Buffer.from(await object.arrayBuffer());
    assert.equal(digest(bytes), checksum, "Recovery object checksum mismatch");
    if (mode === "backup") await backup(target.ref, bytes);
    else console.log("Recovered Auth identity, profile and Storage bytes verified.");
  }
}

function backupDirectory() {
  const directory = resolve(requireValue("TECHMON_BACKUP_DIRECTORY"));
  const location = relative(repository, directory);
  assert.ok(isAbsolute(location) || location === ".." || location.startsWith(`..${sep}`), "Backup files must be outside the repository");
  return directory;
}

async function backup(ref, object) {
  const directory = backupDirectory();
  await mkdir(directory);
  const exports = [
    ["roles.sql", ["--role-only"]],
    ["schema.sql", []],
    ["data.sql", ["--use-copy", "--data-only", "--exclude=storage.buckets_vectors", "--exclude=storage.vector_indexes"]],
    ["history-schema.sql", ["--schema=supabase_migrations"]],
    ["history-data.sql", ["--schema=supabase_migrations", "--use-copy", "--data-only"]],
  ];
  for (const [name, flags] of exports) {
    run(cli, ["db", "dump", `--remote=${ref}`, "--file", join(directory, name), ...flags]);
  }
  await writeFile(join(directory, "recovery.png"), object, { flag: "wx" });
  const checksums = {};
  for (const name of [...exports.map(([name]) => name), "recovery.png"]) {
    checksums[name] = digest(await readFile(join(directory, name)));
  }
  await writeFile(join(directory, "checksums.json"), JSON.stringify(checksums, null, 2) + "\n", { flag: "wx" });
  console.log("Isolated database dump and Storage fixture exported with SHA-256 digests.");
}

try {
  assert.ok(["plan", "apply", "verify", "seed-recovery", "backup", "restore-object", "verify-recovery"].includes(mode),
    "Use plan, apply, verify, seed-recovery, backup, restore-object or verify-recovery");
  const target = isolatedTarget();
  const versions = await verifyMigrationManifest();
  if (mode === "plan" || mode === "apply") {
    checkMigrationState(target.ref, []);
    const args = ["db", "push", `--remote=${target.ref}`];
    if (mode === "plan") run(cli, [...args, "--dry-run"], { stdio: "inherit" });
    else {
      // Leave the CLI's own hosted confirmation enabled.
      const env = { ...process.env };
      delete env.SUPABASE_YES;
      run(cli, args, { stdio: "inherit", env });
      checkCatalog(target.ref, versions);
    }
  } else {
    const state = checkCatalog(target.ref, versions);
    if (mode === "verify") {
      assert.equal(state.users + state.objects, 0, "Use an empty rehearsal project before running synthetic integration tests");
      for (const name of ["TECHMON_TEST_ANON_KEY", "TECHMON_TEST_SERVICE_KEY"]) requireValue(name);
      run(process.execPath, ["--test", "tests/integration/supabase.test.mjs"], {
        stdio: "inherit",
        env: { ...process.env, TECHMON_TEST_API_URL: target.origin, TECHMON_HOSTED_INTEGRATION: target.ref },
      });
    } else {
      if (mode === "seed-recovery") assert.equal(state.users + state.objects, 0, "Seed recovery before adding any other fixtures");
      if (mode === "backup") {
        assert.deepEqual([state.users, state.objects], [1, 1], "Recovery export expects only the single synthetic account and object");
      }
      await recoveryFixture(mode, target);
    }
  }
} catch (error) {
  // Node assertion details can contain credential or backup material.
  console.error(error.message.split("\n")[0]);
  process.exitCode = 1;
}
