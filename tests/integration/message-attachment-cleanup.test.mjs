import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { GET } from "../../app/api/cron/cleanup-message-attachments/route.ts";

const enabled = process.env.TECHMON_TEST_LOCAL_ORPHANS === "1";
const localApi = "http://127.0.0.1:41421";
const psqlArgs = (role = "postgres") => ["exec", "-i", "supabase_db_techmon-readiness", "psql", "-XqAt",
  "-v", "ON_ERROR_STOP=1", "-U", role, "-d", "postgres"];
const sql = (input, role) => execFileSync("docker", psqlArgs(role), { input, encoding: "utf8" });

function checked({ data, error }) {
  assert.ifError(error);
  return data;
}

test("orphan cron removes only expired unreferenced uploads and safely retries", {
  skip: !enabled,
  timeout: 30_000,
}, async () => {
  assert.ok(!process.env.TECHMON_HOSTED_INTEGRATION);
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, localApi);
  assert.ok(process.env.TECHMON_TEST_SERVICE_KEY);
  assert.ok(process.env.TECHMON_TEST_ANON_KEY);
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(localApi, process.env.TECHMON_TEST_SERVICE_KEY, options);
  const actor = createClient(localApi, process.env.TECHMON_TEST_ANON_KEY, options);
  const users = [];
  const paths = [];
  const cronSecret = randomUUID();
  const envBefore = [process.env.CRON_SECRET, process.env.SUPABASE_SERVICE_ROLE_KEY];
  process.env.CRON_SECRET = cronSecret;
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.TECHMON_TEST_SERVICE_KEY;
  const request = (secret) => new Request(localApi, { headers: { authorization: `Bearer ${secret}` } });
  const text = "Synthetic message attachment";
  let pendingConnection;

  async function createUser() {
    const email = `cleanup-${randomUUID()}@example.test`;
    const password = randomUUID();
    const { user } = checked(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
    users.push(user.id);
    return { id: user.id, email, password };
  }

  try {
    const owner = await createUser();
    const recipient = await createUser();
    checked(await actor.auth.signInWithPassword(owner));
    const bucket = actor.storage.from("messages");
    const adminBucket = admin.storage.from("messages");
    const { id: conversation } = checked(await actor.from("conversations")
      .insert({ user1_id: owner.id, user2_id: recipient.id }).select("id").single());
    for (let i = 0; i < 7; i++) {
      const path = `${owner.id}/${randomUUID()}.txt`;
      checked(await bucket.upload(path, text, { contentType: "text/plain" }));
      paths.push(path);
    }
    const [abandoned, live, recent, wrongOwner, concurrent, missing, uploadLocked] = paths;
    const allPaths = paths.map(path => `'${path}'`).join(",");
    const message = (media_url) => ({ conversation_id: conversation, sender_id: owner.id, media_url });
    checked(await actor.from("messages").insert(message(live)));
    // Age only these disposable fixtures. Storage normally refreshes updated_at.
    sql(`begin;
      alter table storage.objects disable trigger update_objects_updated_at;
      update storage.objects set created_at = now() - interval '2 days',
      updated_at = case when name = '${recent}' then now() else now() - interval '2 days' end,
      owner_id = case when name = '${wrongOwner}' then '${recipient.id}' else owner_id end
      where bucket_id = 'messages' and name in (${allPaths});
      alter table storage.objects enable trigger update_objects_updated_at;
      commit;`, "supabase_admin");

    assert.equal((await GET(request("wrong"))).status, 401);
    assert.ok((await actor.rpc("claim_orphan_message_attachments")).error);
    const foreign = createClient(localApi, process.env.TECHMON_TEST_ANON_KEY, options);
    checked(await foreign.auth.signInWithPassword(recipient));
    assert.ok((await foreign.storage.from("messages").upload(abandoned, text)).error);
    assert.ok((await foreign.from("messages").insert({
      ...message(abandoned), sender_id: recipient.id,
    })).error);

    // Hold the same locks taken when a reference or Storage upload is being committed.
    pendingConnection = spawn("docker", psqlArgs(), { stdio: ["pipe", "pipe", "inherit"] });
    const done = once(pendingConnection, "exit");
    const output = createInterface({ input: pendingConnection.stdout });
    const ready = once(output, "line");
    pendingConnection.stdin.write(`begin;
      insert into public.messages (conversation_id, sender_id, media_url)
      values ('${conversation}', '${owner.id}', '${concurrent}');
      set local role authenticated;
      set local "request.jwt.claim.sub" = '${owner.id}';
      select techmon_private.allow_message_attachment_upload('${uploadLocked}');
    `);
    assert.deepEqual(await ready, ["t"]);
    const claims = await Promise.all([
      admin.rpc("claim_orphan_message_attachments"),
      admin.rpc("claim_orphan_message_attachments"),
    ]);
    const jobs = claims.flatMap(checked);
    assert.deepEqual(jobs.map(job => job.object_name).sort(), [abandoned, missing].sort());
    assert.ok((await actor.from("messages").insert(message(abandoned))).error);
    pendingConnection.stdin.end("commit;\n");
    assert.deepEqual(await done, [0, null]);
    sql(`update storage.objects set updated_at = now()
      where bucket_id = 'messages' and name = '${uploadLocked}';`);

    // Simulate an earlier worker deleting bytes and failing before completion.
    checked(await adminBucket.remove([missing]));
    assert.deepEqual(await (await GET(request(cronSecret))).json(), { success: true, cleanedUpCount: 0 });
    sql(`update public.message_attachment_cleanup set lease_until = now() - interval '1 minute'
      where object_name in (${allPaths});`);
    const completion = await GET(request(cronSecret));
    assert.equal(completion.status, 200);
    assert.deepEqual(await completion.json(), { success: true, cleanedUpCount: 2 });
    assert.deepEqual(await (await GET(request(cronSecret))).json(), { success: true, cleanedUpCount: 0 });
    assert.equal(await (await adminBucket.download(live)).data?.text(), text);
    assert.equal(await (await adminBucket.download(concurrent)).data?.text(), text);
    assert.equal(await (await adminBucket.download(recent)).data?.text(), text);
    assert.equal(await (await adminBucket.download(wrongOwner)).data?.text(), text);
    assert.equal(await (await adminBucket.download(uploadLocked)).data?.text(), text);
    assert.ok((await adminBucket.download(abandoned)).error);
    assert.ok((await bucket.upload(abandoned, text)).error, "Tombstoned paths cannot be reused");
  } finally {
    if (pendingConnection?.exitCode === null) pendingConnection.stdin.end("rollback;\n");
    if (paths.length) {
      checked(await admin.storage.from("messages").remove(paths));
      sql(`delete from public.message_attachment_cleanup where object_name in (${paths.map(path => `'${path}'`).join(",")});`);
    }
    for (const id of users) checked(await admin.auth.admin.deleteUser(id));
    for (const [index, name] of ["CRON_SECRET", "SUPABASE_SERVICE_ROLE_KEY"].entries()) {
      if (envBefore[index] === undefined) delete process.env[name];
      else process.env[name] = envBefore[index];
    }
  }
});
