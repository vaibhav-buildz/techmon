import assert from "node:assert/strict";
import { test } from "node:test";

const base = new URL(process.env.TECHMON_SMOKE_URL ?? "https://techmon-beta.vercel.app/");
assert.equal(base.protocol, "https:", "The smoke test requires HTTPS");

for (const path of ["/", "/login", "/signup", "/forgot-password", "/favicon.svg"]) {
  test(`production serves ${path}`, async () => {
    const response = await fetch(new URL(path, base), {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    assert.equal(response.status, 200, response.headers.get("x-vercel-error") ?? "Unexpected response");
    assert.match(response.headers.get("strict-transport-security") ?? "", /max-age=[1-9]\d*/i);
  });
}
