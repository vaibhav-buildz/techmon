import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../app/api/cron/cleanup-stories/route.ts";

test("story cleanup fails closed with an incomplete server configuration", async (t) => {
  t.mock.method(console, "error");
  t.mock.property(process, "env", {});

  const response = await GET(new Request("http://localhost/api/cron/cleanup-stories"));

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "Server configuration error" });
});

test("story cleanup requires the configured bearer token", async (t) => {
  t.mock.property(process, "env", { CRON_SECRET: "synthetic-secret" });

  for (const headers of [{}, { authorization: "Bearer synthetic-other!" }]) {
    const response = await GET(new Request("http://localhost/api/cron/cleanup-stories", { headers }));
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "Unauthorized" });
  }
});

test("story cleanup requires a service role key even with an anonymous key configured", async (t) => {
  t.mock.method(console, "error");
  t.mock.property(process, "env", {
    CRON_SECRET: "synthetic-secret",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "synthetic-anon-key",
  });

  const response = await GET(new Request("http://localhost/api/cron/cleanup-stories", {
    headers: { authorization: "Bearer synthetic-secret" },
  }));

  assert.equal(response.status, 500);
});

test("story cleanup uses the Storage API and completes the claimed lease", async (t) => {
  t.mock.property(process, "env", {
    CRON_SECRET: "synthetic-secret",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-key",
  });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const { pathname } = new URL(url);
    requests.push([init.method, pathname]);
    if (pathname.endsWith("/claim_story_cleanup")) {
      return Response.json([{ object_name: "synthetic/object.jpg", lease_until: "2026-12-12T13:00:00Z" }]);
    }
    if (init.method === "DELETE") return Response.json([]);
    return new Response(null, { status: 204 });
  });

  const response = await GET(new Request("http://localhost/api/cron/cleanup-stories", {
    headers: { authorization: "Bearer synthetic-secret" },
  }));

  assert.equal(response.status, 200);
  assert.deepEqual(requests, [
    ["POST", "/rest/v1/rpc/claim_story_cleanup"],
    ["DELETE", "/storage/v1/object/stories"],
    ["PATCH", "/rest/v1/story_media_cleanup"],
  ]);
  const { success, cleanedUpCount, timestamp } = await response.json();
  assert.equal(success, true);
  assert.equal(cleanedUpCount, 1);
  assert.ok(Number.isFinite(Date.parse(timestamp)));
});

test("story cleanup keeps backend error details out of its response", async (t) => {
  t.mock.method(console, "error");
  t.mock.property(process, "env", {
    CRON_SECRET: "synthetic-secret",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-key",
  });
  t.mock.method(globalThis, "fetch", async () => Response.json(
    { code: "XX000", message: "Synthetic internal detail" }, { status: 500 },
  ));

  const response = await GET(new Request("http://localhost/api/cron/cleanup-stories", {
    headers: { authorization: "Bearer synthetic-secret" },
  }));

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "Story cleanup failed" });
});

test("story cleanup leaves failed deletions available for a later lease", async (t) => {
  t.mock.method(console, "error");
  t.mock.property(process, "env", {
    CRON_SECRET: "synthetic-secret",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-key",
  });
  const calls = t.mock.method(globalThis, "fetch", async (url) => {
    if (new URL(url).pathname.endsWith("/claim_story_cleanup")) {
      return Response.json([{ object_name: "synthetic/object.jpg", lease_until: "2026-12-12T13:00:00Z" }]);
    }
    return Response.json({ message: "Synthetic storage failure" }, { status: 503 });
  });
  const response = await GET(new Request("http://localhost/api/cron/cleanup-stories", {
    headers: { authorization: "Bearer synthetic-secret" },
  }));
  assert.equal(response.status, 503);
  assert.equal(calls.mock.callCount(), 2);
  assert.deepEqual(await response.json(), { error: "Story cleanup incomplete", cleanedUpCount: 0 });
});
