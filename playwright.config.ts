import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const authenticated = process.env.TECHMON_AUTH_E2E === "1";
const browsers = ["chromium", "firefox", "webkit"] as const;
const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

export default defineConfig({
  testDir: authenticated ? "./tests/authenticated" : "./tests/e2e",
  fullyParallel: true,
  workers: 3,
  use: { baseURL, trace: "retain-on-failure" },
  projects: browsers.flatMap((browserName) =>
    Object.entries(viewports).map(([size, viewport]) => ({
      name: `${browserName}-${size}`,
      use: {
        browserName,
        channel: browserName === "chromium" ? "chromium" : undefined,
        viewport,
        hasTouch: size === "mobile",
      },
    })),
  ),
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    timeout: 30_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: authenticated ? "http://127.0.0.1:41421" : "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: authenticated ? process.env.TECHMON_TEST_ANON_KEY ?? "" : "synthetic-build-key",
      CRON_SECRET: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    },
  },
});
