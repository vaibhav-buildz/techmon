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

test("story cleanup returns the count after a successful RPC", async (t) => {
  t.mock.property(process, "env", {
    CRON_SECRET: "synthetic-secret",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-key",
  });
  const rpc = t.mock.method(globalThis, "fetch", async () => Response.json(4));

  const response = await GET(new Request("http://localhost/api/cron/cleanup-stories", {
    headers: { authorization: "Bearer synthetic-secret" },
  }));

  assert.equal(response.status, 200);
  assert.equal(rpc.mock.callCount(), 1);
  assert.equal(new URL(rpc.mock.calls[0].arguments[0]).pathname, "/rest/v1/rpc/cleanup_expired_stories");
  const { success, cleanedUpCount, timestamp } = await response.json();
  assert.equal(success, true);
  assert.equal(cleanedUpCount, 4);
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
