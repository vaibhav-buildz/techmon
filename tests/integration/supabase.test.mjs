import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const url = new URL(process.env.TECHMON_TEST_API_URL ?? "http://127.0.0.1:41421");
assert.equal(url.origin, "http://127.0.0.1:41421", "Run against TechMon's local stack");
assert.ok(process.env.TECHMON_TEST_SERVICE_KEY && process.env.TECHMON_TEST_ANON_KEY, "Missing local stack credentials");

const client = (key = process.env.TECHMON_TEST_ANON_KEY) => createClient(url.origin, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const admin = client(process.env.TECHMON_TEST_SERVICE_KEY);
const users = [];

function result(response) {
  assert.ifError(response.error);
  return response.data;
}

let sender;
let recipient;
let outsider;

before(async () => {
  for (let i = 0; i < 3; i += 1) {
    const email = `integration-${randomUUID()}@example.test`;
    const password = randomUUID();
    const { user } = result(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
    const api = client();
    users.push({ api, id: user.id });
    const { session } = result(await api.auth.signInWithPassword({ email, password }));
    await api.realtime.setAuth(session.access_token);
  }
  [sender, recipient, outsider] = users;
});

after(async () => {
  for (const { api, id } of users) {
    await api.removeAllChannels();
    result(await admin.auth.admin.deleteUser(id));
  }
});

test("INT-01 authenticated profile edits and archive visibility use the actual Data API", async () => {
  const who = result(await sender.api.auth.getUser()).user;
  assert.equal(who.id, sender.id);
  result(await sender.api.from("profiles").update({ headline: "Integration profile" }).eq("id", sender.id).select().single());
  const post = result(await sender.api.from("posts").insert({ content: "Synthetic archived post", user_id: sender.id, archived: true }).select().single());
  assert.equal(result(await outsider.api.from("posts").select("id").eq("id", post.id)).length, 0);
  assert.equal(result(await sender.api.from("posts").select("id").eq("id", post.id)).length, 1);
});

test("INT-02 newly created groups have an owner membership and private visibility", async () => {
  const group = result(await sender.api.from("groups").insert({ created_by: sender.id, name: "Synthetic private group", is_private: true }).select().single());
  const memberships = result(await sender.api.from("group_members").select("role").eq("group_id", group.id));
  assert.equal(memberships[0]?.role, "admin");
  assert.equal(result(await outsider.api.from("groups").select("id").eq("id", group.id)).length, 0);
});

test("INT-03 message attachments are accessible through Storage only to the participants", async () => {
  const path = `${sender.id}/${randomUUID()}.txt`;
  const bucket = (actor) => actor.api.storage.from("messages");
  try {
    const conversation = result(await sender.api.from("conversations").insert({ user1_id: sender.id, user2_id: recipient.id }).select().single());
    result(await bucket(sender).upload(path, "Synthetic attachment", { contentType: "text/plain" }));
    result(await sender.api.from("messages").insert({
      sender_id: sender.id, conversation_id: conversation.id, media_url: path, media_type: "document",
    }));
    const { signedUrl } = result(await bucket(recipient).createSignedUrl(path, 30));
    assert.equal(await (await fetch(signedUrl)).text(), "Synthetic attachment");
    assert.ok((await bucket(outsider).createSignedUrl(path, 30)).error);
  } finally {
    result(await bucket(sender).remove([path]));
  }
});

test("INT-04 authorized Realtime subscription receives a committed message", { timeout: 20_000 }, async () => {
  const conversation = result(await sender.api.from("conversations").insert({ user1_id: sender.id, user2_id: outsider.id }).select().single());
  const channel = outsider.api.channel(`integration-${randomUUID()}`);
  let onMessage;
  const received = new Promise((resolve) => { onMessage = resolve; });
  try {
    channel.on("postgres_changes", {
      event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversation.id}`,
    }, ({ new: row }) => onMessage(row));
    await new Promise((resolve, reject) => {
      channel.subscribe((status, error) => {
        if (status === "SUBSCRIBED") resolve();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(error ?? new Error(status));
      }, 10_000);
    });
    result(await sender.api.from("messages").insert({ sender_id: sender.id, conversation_id: conversation.id, content: "Synthetic realtime payload" }));
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Message event was not delivered")), 6000);
      });
      assert.equal((await Promise.race([received, timeout])).content, "Synthetic realtime payload");
    } finally {
      clearTimeout(timer);
    }
  } finally {
    await outsider.api.removeChannel(channel);
  }
});

test("INT-05 cleanup deletes expired media through Storage and preserves active stories", async (t) => {
  const { GET } = await import("../../app/api/cron/cleanup-stories/route.ts");
  const bucket = sender.api.storage.from("stories");
  const expired = `${sender.id}/${randomUUID()}.txt`;
  const active = `${sender.id}/${randomUUID()}.txt`;

  try {
    for (const [path, ttl] of [[expired, -60000], [active, 86400000]]) {
      result(await bucket.upload(path, "Synthetic story", { contentType: "text/plain" }));
      result(await sender.api.from("stories").insert({
        user_id: sender.id,
        media_type: "image",
        media_url: bucket.getPublicUrl(path).data.publicUrl,
        expires_at: new Date(Date.now() + ttl).toISOString(),
      }));
    }
    t.mock.property(process, "env", {
      NEXT_PUBLIC_SUPABASE_URL: url.origin,
      SUPABASE_SERVICE_ROLE_KEY: process.env.TECHMON_TEST_SERVICE_KEY,
      CRON_SECRET: "synthetic-techmon-cron",
    });
    const request = new Request("http://127.0.0.1/api/cron/cleanup-stories", {
      headers: { authorization: "Bearer synthetic-techmon-cron" },
    });

    const first = await GET(request);
    assert.equal(first.status, 200);
    assert.equal((await first.json()).cleanedUpCount, 1);
    assert.ok((await bucket.download(expired)).error);
    assert.equal(await (await result(await bucket.download(active))).text(), "Synthetic story");
    const second = await GET(request);
    assert.equal(second.status, 200);
    assert.equal((await second.json()).cleanedUpCount, 0);
  } finally {
    await admin.storage.from("stories").remove([expired, active]);
    await admin.from("story_media_cleanup").delete().eq("object_name", expired);
  }
});
