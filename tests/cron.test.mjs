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
