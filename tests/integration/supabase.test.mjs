import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { isolatedTarget } from "../../scripts/isolated-target.mjs";

const url = new URL(process.env.TECHMON_TEST_API_URL ?? "http://127.0.0.1:41421");
if (process.env.TECHMON_HOSTED_INTEGRATION) {
  const isolated = isolatedTarget();
  assert.equal(process.env.TECHMON_HOSTED_INTEGRATION, isolated.ref);
  assert.equal(url.href, `${isolated.origin}/`);
} else {
  assert.equal(url.href, "http://127.0.0.1:41421/", "Run against TechMon's local stack");
}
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

function subscribeToMessageInserts(api, onInsert, filter) {
  const ready = Promise.withResolvers();
  const channel = api.channel(`integration-${randomUUID()}`)
    .on("postgres_changes", {
      event: "INSERT", schema: "public", table: "messages", ...(filter && { filter }),
    }, ({ new: row }) => onInsert(row))
    .on("system", {}, ({ extension, status, message }) => {
      if (extension !== "postgres_changes") return;
      if (status === "ok") ready.resolve();
      if (status === "error") ready.reject(new Error(message ?? "Postgres Changes failed"));
    })
    .subscribe((status, error) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") ready.reject(error ?? new Error(status));
    }, 10_000);
  return { channel, ready: ready.promise };
}

async function realtimeResult(promise, message) {
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), 10_000);
    });
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlLgAAAAASUVORK5CYII=", "base64");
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

test("INT-15 expired story rows remain visible only while the author highlights them", async () => {
  const story = result(await admin.from("stories").insert({
    user_id: sender.id,
    media_url: `${url.origin}/storage/v1/object/public/stories/${sender.id}/${randomUUID()}.png`,
    media_type: "image",
    expires_at: new Date(Date.now() - 60_000).toISOString(),
  }).select("id").single());
  const storyRows = async (api) => result(await api.from("stories").select("id").eq("id", story.id));
  assert.deepEqual(await storyRows(sender.api), [story]);
  assert.deepEqual(await storyRows(outsider.api), []);
  assert.deepEqual(await storyRows(client()), []);

  const highlight = result(await sender.api.from("highlights")
    .insert({ user_id: sender.id, title: "Synthetic public highlight" }).select("id").single());
  result(await sender.api.from("highlight_stories").insert({ highlight_id: highlight.id, story_id: story.id }));
  assert.deepEqual(await storyRows(outsider.api), [story]);
  assert.deepEqual(await storyRows(client()), [story]);

  result(await sender.api.from("highlights").delete().eq("id", highlight.id));
  assert.deepEqual(await storyRows(sender.api), [story]);
  assert.deepEqual(await storyRows(outsider.api), []);
});

test("INT-02 newly created groups have an owner membership and private visibility", async () => {
  const group = result(await sender.api.from("groups").insert({ created_by: sender.id, name: "Synthetic private group", is_private: true }).select().single());
  const memberships = result(await sender.api.from("group_members").select("role").eq("group_id", group.id));
  assert.equal(memberships[0]?.role, "admin");
  assert.equal(result(await outsider.api.from("groups").select("id").eq("id", group.id)).length, 0);
});

test("INT-14 a populated group directory returns counts without revealing private groups", async () => {
  const owner = sender.id;
  const publicGroups = result(await sender.api.from("groups").insert(
    Array.from({ length: 100 }, (_, index) => ({
      created_by: owner, name: `Synthetic directory group ${index}`, is_private: false,
    })),
  ).select("id"));
  const privateGroups = result(await sender.api.from("groups").insert(
    Array.from({ length: 100 }, (_, index) => ({
      created_by: owner, name: `Synthetic private directory group ${index}`, is_private: true,
    })),
  ).select("id"));
  const [privateGroup] = privateGroups;
  result(await admin.from("group_members").insert({
    group_id: privateGroup.id, user_id: recipient.id, role: "member",
  }));

  const groupIds = [...publicGroups, ...privateGroups].map(({ id }) => id);
  const otherCounts = result(await outsider.api.rpc("get_group_member_counts", { group_ids: groupIds }));
  assert.equal(otherCounts.length, publicGroups.length);
  assert.deepEqual(
    new Set(otherCounts.filter(({ member_count }) => member_count === 1).map(({ group_id }) => group_id)),
    new Set(publicGroups.map(({ id }) => id)),
  );
  const memberCounts = result(await recipient.api.rpc("get_group_member_counts", { group_ids: groupIds }));
  assert.equal(memberCounts.length, publicGroups.length + 1);
  assert.equal(memberCounts.find(({ group_id }) => group_id === privateGroup.id)?.member_count, 2);
});

test("INT-03 new and legacy message attachments are private and accessible to participants", async () => {
  const bucket = (actor) => actor.api.storage.from("messages");
  const paths = [];
  try {
    const conversation = result(await sender.api.from("conversations").insert({ user1_id: sender.id, user2_id: recipient.id }).select().single());
    for (const legacy of [false, true]) {
      const path = `${sender.id}/${randomUUID()}.txt`;
      const text = legacy ? "Synthetic legacy attachment" : "Synthetic attachment";
      result(await bucket(sender).upload(path, text, { contentType: "text/plain" }));
      paths.push(path);
      const media_url = legacy ? `https://techmon-preview.example.test/storage/v1/object/public/messages/${path}` : path;
      const message = result(await sender.api.from("messages").insert({
        sender_id: sender.id, conversation_id: conversation.id, media_url, media_type: "document",
      }).select("id").single());
      const { signedUrl } = result(await bucket(recipient).createSignedUrl(path, 30));
      assert.equal(await (await fetch(signedUrl)).text(), text);
      assert.ok((await bucket(outsider).createSignedUrl(path, 30)).error);
      const publicResponse = await fetch(bucket(sender).getPublicUrl(path).data.publicUrl);
      assert.ok(!publicResponse.ok, "A former public URL must not serve a private message object");
      result(await sender.api.from("messages").update({ deleted: true }).eq("id", message.id).select("id").single());
      assert.ok((await bucket(recipient).createSignedUrl(path, 30)).error);
    }
  } finally {
    if (paths.length) result(await bucket(sender).remove(paths));
  }
});

test("INT-04 Realtime delivers private messages only to their participants", { timeout: 30_000 }, async () => {
  const conversation = result(await sender.api.from("conversations").insert({ user1_id: sender.id, user2_id: outsider.id }).select().single());
  const control = result(await sender.api.from("conversations").insert({ user1_id: recipient.id, user2_id: sender.id }).select().single());
  const participantReceived = Promise.withResolvers();
  const controlReceived = Promise.withResolvers();
  const observerRows = [];
  const participant = subscribeToMessageInserts(outsider.api, participantReceived.resolve, `conversation_id=eq.${conversation.id}`);
  const observer = subscribeToMessageInserts(recipient.api, (row) => {
    observerRows.push(row.conversation_id);
    if (row.conversation_id === control.id) controlReceived.resolve();
  });
  try {
    await realtimeResult(Promise.all([participant.ready, observer.ready]), "Postgres Changes did not become ready");
    const payload = "Synthetic private Realtime payload";
    const sent = result(await sender.api.from("messages").insert({
      sender_id: sender.id, conversation_id: conversation.id, content: payload,
    }).select("id").single());
    assert.deepEqual(result(await recipient.api.from("messages").select("id").eq("id", sent.id)), []);
    // The later control event proves the observer subscribed and processed this part of the stream.
    result(await sender.api.from("messages").insert({ sender_id: sender.id, conversation_id: control.id, content: "Synthetic observer control" }));
    const received = await realtimeResult(participantReceived.promise, "Private message was not delivered to its participant");
    await realtimeResult(controlReceived.promise, "The observer's control message was not delivered");
    assert.equal(received.content, payload);
    assert.ok(!observerRows.includes(conversation.id), "Private insert was delivered to a non-participant");
  } finally {
    await Promise.all([
      outsider.api.removeChannel(participant.channel),
      recipient.api.removeChannel(observer.channel),
    ]);
  }
});

test("INT-05 cleanup removes unhighlighted expired media and preserves active and highlighted stories", async (t) => {
  const { GET } = await import("../../app/api/cron/cleanup-stories/route.ts");
  const bucket = sender.api.storage.from("stories");
  const expired = `${sender.id}/${randomUUID()}.png`;
  const active = `${sender.id}/${randomUUID()}.png`;
  const highlighted = `${sender.id}/${randomUUID()}.png`;

  try {
    for (const [path, ttl] of [[expired, -60000], [active, 86400000], [highlighted, -60000]]) {
      result(await bucket.upload(path, image, { contentType: "image/png" }));
      const story = result(await sender.api.from("stories").insert({
        user_id: sender.id,
        media_type: "image",
        media_url: bucket.getPublicUrl(path).data.publicUrl,
        expires_at: new Date(Date.now() + ttl).toISOString(),
      }).select("id").single());
      if (path === highlighted) {
        const highlight = result(await sender.api.from("highlights")
          .insert({ user_id: sender.id, title: "Synthetic cleanup exclusion" }).select("id").single());
        result(await sender.api.from("highlight_stories").insert({ story_id: story.id, highlight_id: highlight.id }));
      }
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
    for (const path of [active, highlighted]) {
      assert.deepEqual(Buffer.from(await result(await bucket.download(path)).arrayBuffer()), image);
    }
    const second = await GET(request);
    assert.equal(second.status, 200);
    assert.equal((await second.json()).cleanedUpCount, 0);
  } finally {
    await admin.storage.from("stories").remove([expired, active, highlighted]);
    await admin.from("story_media_cleanup").delete().eq("object_name", expired);
  }
});

test("INT-06 account restrictions apply to an already authenticated session", async () => {
  try {
    result(await admin.from("profiles").update({ is_banned: true }).eq("id", outsider.id));
    assert.equal(result(await outsider.api.rpc("account_can_access")), false);
    assert.deepEqual(result(await outsider.api.from("profiles").select("id").eq("id", recipient.id)), []);
    assert.ok((await outsider.api.from("posts").insert({ user_id: outsider.id, content: "Synthetic restricted write" })).error);
    assert.ok((await outsider.api.storage.from("stories").upload(`${outsider.id}/${randomUUID()}.txt`, "Synthetic restricted upload")).error);
  } finally {
    result(await admin.from("profiles").update({ is_banned: false }).eq("id", outsider.id));
  }
  assert.equal(result(await outsider.api.rpc("account_can_access")), true);
});

test("INT-07 concurrent poll votes preserve both participants' choices", async () => {
  const conversation = result(await recipient.api.from("conversations").insert({
    user1_id: recipient.id, user2_id: outsider.id,
  }).select().single());
  const { id } = result(await recipient.api.from("messages").insert({
    conversation_id: conversation.id,
    sender_id: recipient.id,
    media_type: "poll",
    content: JSON.stringify({ question: "Choose one", options: ["One", "Two"], votes: {} }),
  }).select().single());
  const votes = await Promise.all([
    recipient.api.rpc("vote_on_message", { target_message: id, option_index: 0 }),
    outsider.api.rpc("vote_on_message", { target_message: id, option_index: 1 }),
  ]);
  votes.forEach(result);
  const { content } = result(await recipient.api.from("messages").select("content").eq("id", id).single());
  assert.deepEqual(JSON.parse(content).votes, { [recipient.id]: 0, [outsider.id]: 1 });
  assert.ok((await sender.api.rpc("vote_on_message", { target_message: id, option_index: 0 })).error);
});

test("INT-08 notification updates preserve the event payload", async () => {
  const notification = result(await admin.from("notifications").insert({
    recipient_id: recipient.id, actor_id: sender.id, type: "message", message: "Synthetic notification",
  }).select().single());
  assert.ok((await recipient.api.from("notifications").update({ message: "Changed text" }).eq("id", notification.id)).error);
  result(await recipient.api.from("notifications").update({ read: true }).eq("id", notification.id).select().single());
  assert.deepEqual(result(await outsider.api.from("notifications").select("id").eq("id", notification.id)), []);
});

test("INT-09 public media enforces uploader folders and permitted types", async () => {
  const path = `${sender.id}/${randomUUID()}.png`;
  const bucket = (actor) => actor.api.storage.from("avatars");
  try {
    assert.ok((await bucket(outsider).upload(path, image, { contentType: "image/png" })).error);
    assert.ok((await bucket(sender).upload(path, "invalid mime", { contentType: "text/plain" })).error);
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1);
    image.copy(oversized);
    const rejected = await bucket(sender).upload(path, oversized, { contentType: "image/png" });
    assert.ok(rejected.error, "Avatar bucket must reject a file over 5 MiB");
    result(await bucket(sender).upload(path, oversized.subarray(0, -1), { contentType: "image/png" }));
    const atLimit = result(await bucket(sender).download(path));
    assert.equal(atLimit.size, 5 * 1024 * 1024);
    result(await bucket(sender).remove([path]));
    result(await bucket(sender).upload(path, image, { contentType: "image/png" }));
    await bucket(outsider).remove([path]);
    assert.deepEqual(Buffer.from(await result(await bucket(sender).download(path)).arrayBuffer()), image);
    result(await bucket(sender).remove([path]));
    assert.ok((await bucket(sender).download(path)).error);
  } finally {
    await admin.storage.from("avatars").remove([path]);
  }
});

test("INT-10 submitting and deduplicating applications sends one job notification", async () => {
  const job = result(await sender.api.from("job_listings").insert({
    posted_by: sender.id, title: "Synthetic role", company: "TechMon QA", description: "Test fixture",
  }).select("id").single());
  const values = { job_id: job.id, applicant_id: recipient.id, message: "Synthetic application" };
  result(await recipient.api.from("job_applications").insert(values));
  assert.ok((await recipient.api.from("job_applications").insert(values)).error);
  assert.equal(result(await sender.api.from("notifications").select("actor_id,type")
    .eq("job_id", job.id).single()).type, "job_application");
  assert.deepEqual(result(await outsider.api.from("job_applications").select("id").eq("job_id", job.id)), []);
});

test("INT-11 feed interactions, concurrent follows, saved collections and login history respect ownership", async () => {
  const post = result(await sender.api.from("posts").insert({
    user_id: sender.id, type: "code", code_lang: "typescript", content: "const fixture = true",
  }).select("id").single());
  const follow = { follower_id: recipient.id, following_id: sender.id };
  const attempts = await Promise.all([recipient.api.from("follows").insert(follow), recipient.api.from("follows").insert(follow)]);
  assert.equal(attempts.filter(attempt => !attempt.error).length, 1);
  assert.equal(attempts.find(attempt => attempt.error)?.error.code, "23505");
  result(await recipient.api.from("likes").insert({ user_id: recipient.id, post_id: post.id }));
  assert.ok((await recipient.api.from("likes").insert({ user_id: recipient.id, post_id: post.id })).error);
  const comment = result(await recipient.api.from("comments").insert({
    user_id: recipient.id, post_id: post.id, content: "Synthetic comment",
  }).select("id").single());
  assert.equal(result(await sender.api.from("comments").select("id").eq("id", comment.id)).length, 1);
  const collection = result(await recipient.api.from("collections").insert({
    user_id: recipient.id, name: "Synthetic collection",
  }).select("id").single());
  result(await recipient.api.from("saved_posts").insert({
    user_id: recipient.id, post_id: post.id, collection_id: collection.id,
  }));
  assert.deepEqual(result(await outsider.api.from("saved_posts").select("post_id").eq("post_id", post.id)), []);
  const history = result(await recipient.api.from("login_history")
    .insert({ user_id: recipient.id, device: "Synthetic browser" }).select("id").single());
  assert.deepEqual(result(await recipient.api.from("login_history").select("id").eq("id", history.id)), [history]);
  assert.deepEqual(result(await outsider.api.from("login_history").select("id").eq("id", history.id)), []);
});

test("INT-12 an abandoned cleanup lease is recovered without duplicate deletion", async (t) => {
  const { GET } = await import("../../app/api/cron/cleanup-stories/route.ts");
  const path = `${sender.id}/${randomUUID()}.png`;
  const bucket = sender.api.storage.from("stories");

  try {
    result(await bucket.upload(path, image, { contentType: "image/png" }));
    result(await sender.api.from("stories").insert({
      user_id: sender.id, media_type: "image", media_url: bucket.getPublicUrl(path).data.publicUrl,
      expires_at: new Date(Date.now() - 60_000).toISOString(),
    }));
    const jobs = result(await admin.rpc("claim_story_cleanup", { public_url_prefix: bucket.getPublicUrl("").data.publicUrl }));
    assert.ok(jobs.some((job) => job.object_name === path));
    assert.deepEqual(Buffer.from(await result(await bucket.download(path)).arrayBuffer()), image);

    t.mock.property(process, "env", {
      NEXT_PUBLIC_SUPABASE_URL: url.origin,
      SUPABASE_SERVICE_ROLE_KEY: process.env.TECHMON_TEST_SERVICE_KEY,
      CRON_SECRET: "synthetic-techmon-cron",
    });
    const request = new Request("http://127.0.0.1/api/cron/cleanup-stories", {
      headers: { authorization: "Bearer synthetic-techmon-cron" },
    });
    const whileLeased = await GET(request);
    assert.equal(whileLeased.status, 200);
    assert.equal((await whileLeased.json()).cleanedUpCount, 0);

    result(await admin.from("story_media_cleanup").update({
      lease_until: new Date(Date.now() - 1000).toISOString(),
    }).eq("object_name", path));
    const recovered = await GET(request);
    assert.equal(recovered.status, 200);
    assert.equal((await recovered.json()).cleanedUpCount, 1);
    assert.ok((await bucket.download(path)).error);
    const repeated = await GET(request);
    assert.equal(repeated.status, 200);
    assert.equal((await repeated.json()).cleanedUpCount, 0);
  } finally {
    await admin.storage.from("stories").remove([path]);
    await admin.from("story_media_cleanup").delete().eq("object_name", path);
  }
});

test("INT-13 members can leave and group moderation respects role boundaries", async () => {
  const team = result(await sender.api.from("groups").insert({
    created_by: sender.id, name: "Synthetic membership lifecycle", is_private: true,
  }).select("id").single());

  result(await admin.from("group_members").insert([
    { group_id: team.id, user_id: recipient.id, role: "moderator" },
    { group_id: team.id, user_id: outsider.id, role: "member" },
  ]));

  const remove = (actor, userId) => actor.api.from("group_members").delete()
    .match({ group_id: team.id, user_id: userId }).select("user_id");

  assert.deepEqual(result(await remove(outsider, recipient.id)), []);
  assert.deepEqual(result(await remove(recipient, sender.id)), []);
  assert.deepEqual(result(await remove(outsider, outsider.id)), [{ user_id: outsider.id }]);
  assert.deepEqual(result(await outsider.api.from("groups").select("id").eq("id", team.id)), []);

  result(await admin.from("group_members").insert({
    group_id: team.id, user_id: outsider.id, role: "member",
  }));
  assert.deepEqual(result(await remove(recipient, outsider.id)), [{ user_id: outsider.id }]);
  assert.deepEqual(result(await remove(sender, recipient.id)), [{ user_id: recipient.id }]);
  assert.deepEqual(result(await sender.api.from("group_members").select("user_id").eq("group_id", team.id)),
    [{ user_id: sender.id }]);
});
