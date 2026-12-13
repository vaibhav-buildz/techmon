import assert from "node:assert/strict";
import { chromium } from "playwright";
import { isolatedTarget } from "./isolated-target.mjs";

const productionHosts = new Set([
  "techmon-beta.vercel.app",
  "techmon-vansh9793693385-sources-projects.vercel.app",
  "techmon-git-master-vansh9793693385-sources-projects.vercel.app",
]);

try {
  const { origin: expectedApi } = isolatedTarget();
  const preview = new URL(process.env.TECHMON_PREVIEW_ORIGIN ?? "");
  assert.ok(preview.protocol === "https:" && preview.hostname.endsWith(".vercel.app") &&
    !productionHosts.has(preview.hostname) && preview.href === `${preview.origin}/`, "Use the isolated Vercel deployment URL");

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/auth/v1/authorize" && url.origin !== preview.origin) {
        await route.fulfill({ contentType: "text/plain", body: "OAuth request intercepted for Preview verification" });
      } else if (url.origin === preview.origin) {
        const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
        if (secret) {
          const headers = { ...route.request().headers(), "x-vercel-protection-bypass": secret };
          const response = await route.fetch({ headers, maxRedirects: 0, maxRetries: 0 });
          await route.fulfill({ response });
        } else {
          await route.continue();
        }
      } else {
        await route.abort();
      }
    });

    for (const [label, provider] of [["Google", "google"], ["GitHub", "github"]]) {
      const response = await page.goto(`${preview.origin}/login`);
      assert.ok(response?.ok(), "Preview login page unavailable. Check deployment protection.");
      const [request] = await Promise.all([
        page.waitForRequest((outgoing) => new URL(outgoing.url()).pathname === "/auth/v1/authorize"),
        page.getByRole("button", { name: `Sign in with ${label}` }).click(),
      ]);
      const actual = new URL(request.url());
      assert.equal(actual.origin, expectedApi, "Preview compiled with an unexpected Supabase origin");
      assert.equal(actual.searchParams.get("provider"), provider);
      assert.equal(actual.searchParams.get("redirect_to"), `${preview.origin}/auth/callback`);
    }
    console.log("Both Preview OAuth entry points target the isolated backend and exact callback.");
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(error.message.split("\n")[0]);
  process.exitCode = 1;
}
