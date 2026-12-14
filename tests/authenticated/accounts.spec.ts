import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn, test as authenticatedTest } from "./fixtures";

const localApi = "http://127.0.0.1:41421";

for (const banned of [false, true]) {
  test(banned ? "restricted accounts are signed out" : "real sign-in opens the profile and persists on reload", async ({ page }) => {
    const key = process.env.TECHMON_TEST_SERVICE_KEY;
    if (!key) throw new Error("Missing local TechMon service role key");
    const admin = createClient(localApi, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const email = `browser-${randomUUID()}@example.test`;
    const password = randomUUID();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("Synthetic user creation failed");

    try {
      if (banned) {
        const restriction = await admin.from("profiles").update({ is_banned: true }).eq("id", data.user.id).select("id").single();
        if (restriction.error) throw restriction.error;
      }
      await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
      await page.goto("/login");
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.locator("form").getByRole("button", { name: "Sign In" }).click();

      if (banned) {
        await expect(page.locator("form").getByRole("alert")).toHaveText("This account is restricted.");
        await expect(page).toHaveURL(/\/login$/);
      } else {
        await expect(page).toHaveURL(/\/profile\/browser-/);
        await page.reload();
        await expect(page).toHaveURL(/\/profile\/browser-/);
        await expect(page.getByRole("link", { name: /edit profile/i })).toBeVisible();
      }
    } finally {
      await admin.auth.admin.deleteUser(data.user.id);
    }
  });
}

test("local confirmation email activates a newly registered account", async ({ page }) => {
  const adminKey = process.env.TECHMON_TEST_SERVICE_KEY;
  if (!adminKey) throw new Error("Missing local TechMon service role key");
  const admin = createClient(localApi, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `confirm-${randomUUID()}@example.test`;
  const password = randomUUID();
  const mailbox = new URL("http://127.0.0.1:41424/view/latest.html");
  mailbox.searchParams.set("query", `to:${email}`);

  try {
    await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
    await page.goto("/signup");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.locator("form").getByRole("button", { name: "Sign Up" }).click();
    await expect(page.getByRole("status")).toContainText("Check your inbox");

    const confirmation = await readVerificationLink(page, mailbox);
    await page.goto(confirmation.toString());
    await expect(page).toHaveURL(/\/profile\/confirm-/);
  } finally {
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
    const created = data?.users.find((user) => user.email === email);
    if (created) await admin.auth.admin.deleteUser(created.id);
  }
});

async function readVerificationLink(page: Page, mailbox: URL): Promise<URL> {
  let confirmation: URL | undefined;
  await expect.poll(async () => {
      const response = await page.request.get(mailbox.toString());
      if (!response.ok()) return false;
      const body = await response.text();
      for (const match of body.matchAll(/href="([^"]+)"/g)) {
        const link = new URL(match[1].replaceAll("&amp;", "&"), localApi);
        if (link.origin === localApi && link.pathname === "/auth/v1/verify") confirmation = link;
      }
      return Boolean(confirmation);
    }).toBe(true);
  if (!confirmation) throw new Error("Missing local confirmation link");
  return confirmation;
}

test("recovery email resets the password for an existing synthetic account", async ({ page }) => {
  const key = process.env.TECHMON_TEST_SERVICE_KEY;
  if (!key) throw new Error("Missing local TechMon service role key");
  const admin = createClient(localApi, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `recovery-${randomUUID()}@example.test`;
  const previousPassword = randomUUID();
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password: previousPassword, email_confirm: true });
  if (error || !data.user) throw error ?? new Error("Synthetic user creation failed");
  const mailbox = new URL("http://127.0.0.1:41424/view/latest.html");
  mailbox.searchParams.set("query", `to:${email}`);

  try {
    await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
    await page.goto("/forgot-password");
    await page.locator('input[type="email"]').fill(email);
    await page.getByRole("button", { name: "Send Reset Link" }).click();
    await expect(page.getByText("If an account exists", { exact: false })).toBeVisible();
    const confirmation = await readVerificationLink(page, mailbox);
    await page.goto(confirmation.toString());
    await page.getByPlaceholder("At least 6 characters").fill(password);
    await page.getByPlaceholder("Repeat new password").fill(password);
    await page.getByRole("button", { name: "Reset Password" }).click();
    await expect(page.getByText("Password updated successfully", { exact: false })).toBeVisible();
    const anonKey = process.env.TECHMON_TEST_ANON_KEY;
    if (!anonKey) throw new Error("Missing local TechMon anonymous key");
    const verifier = createClient(localApi, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const oldLogin = await verifier.auth.signInWithPassword({ email, password: previousPassword });
    expect(oldLogin.error?.code).toBe("invalid_credentials");
    const newLogin = await verifier.auth.signInWithPassword({ email, password });
    expect(newLogin.error).toBeNull();
    expect(newLogin.data.user?.id).toBe(data.user.id);
  } finally {
    await admin.auth.admin.deleteUser(data.user.id);
  }
});

test("a local Auth redirect opens the profile through the app callback", async ({ page, baseURL }) => {
  const serviceKey = process.env.TECHMON_TEST_SERVICE_KEY;
  if (!serviceKey) throw new Error("Missing local TechMon service role key");
  const admin = createClient(localApi, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `callback-${randomUUID()}@example.test`;
  const { data: account, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  try {
    const link = await admin.auth.admin.generateLink({
      type: "magiclink", email, options: { redirectTo: `${baseURL}/auth/callback` },
    });
    if (link.error) throw link.error;
    expect(new URL(link.data.properties.action_link).origin).toBe(localApi);
    await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
    await page.goto(link.data.properties.action_link);
    await expect(page).toHaveURL(/\/profile\/callback-/);
    await expect(page.getByRole("link", { name: /edit profile/i })).toBeVisible();
  } finally {
    const result = await admin.auth.admin.deleteUser(account.user.id);
    if (result.error) throw result.error;
  }
});

test("an invalid local recovery token stays on the rejected-link screen", async ({ page, baseURL }) => {
  await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
  const verification = new URL("/auth/v1/verify", localApi);
  verification.search = new URLSearchParams({
    token: randomUUID(), type: "recovery", redirect_to: `${baseURL}/reset-password`,
  }).toString();
  await page.goto(verification.toString());
  await expect(page).toHaveURL(/\/reset-password/);
  await expect(page.getByRole("link", { name: "Request New Reset Link" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset Password", exact: true })).toHaveCount(0);
});

test("a simulated OAuth consent denial leaves the browser signed out", async ({ page }) => {
  await page.route("https://**/*", route => route.abort("blockedbyclient"));
  const error = new URLSearchParams({
    error: "access_denied", error_code: "access_denied", error_description: "Synthetic provider denial",
  });
  await page.goto(`/auth/callback#${error}`);
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/profile/edit");
  await expect(page).toHaveURL(/\/login$/);
});

for (const [provider, label] of [["google", "Google"], ["github", "GitHub"]]) {
  authenticatedTest(`simulated ${label} consent returns through the local Auth callback`, async ({ page, baseURL, accounts }) => {
    const callback = new URL("/auth/callback", baseURL).toString();
    const generated = await accounts.admin.auth.admin.generateLink({
      type: "magiclink", email: accounts.owner.email, options: { redirectTo: callback },
    });
    if (generated.error) throw generated.error;
    const verification = new URL(generated.data.properties.action_link);
    expect(verification.origin).toBe(localApi);
    await page.route("https://**/*", route => route.abort("blockedbyclient"));
    await page.route(`${localApi}/auth/v1/authorize?*`, async (route) => {
      const url = new URL(route.request().url());
      expect(url.searchParams.get("provider")).toBe(provider);
      expect(url.searchParams.get("redirect_to")).toBe(callback);
      // WebKit on Linux rejects intercepted HTTP redirects. Return a consent
      // response that navigates to the same local Auth verification URL.
      const destination = JSON.stringify(verification.toString()).replaceAll("<", "\\u003c");
      await route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><script>location.replace(${destination})</script>`,
      });
    });
    await page.goto("/login");
    await page.getByRole("button", { name: `Sign in with ${label}` }).click();
    await expect(page).toHaveURL(`/profile/${accounts.owner.username}`);
  });
}

authenticatedTest("an expired cached session renews through local Auth", async ({ page, accounts }) => {
  await signIn(page, accounts.owner);
  await page.addInitScript(() => {
    if (location.pathname !== "/profile/edit") return;
    const key = Object.keys(localStorage).find(name => name.startsWith("sb-") && name.endsWith("-auth-token"));
    const stored = key && localStorage.getItem(key);
    if (key && stored) localStorage.setItem(key, JSON.stringify({ ...JSON.parse(stored), expires_at: 1 }));
  });

  const refreshed = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === localApi && url.pathname === "/auth/v1/token" &&
      url.searchParams.get("grant_type") === "refresh_token" && response.ok();
  });
  await page.goto("/profile/edit");
  await refreshed;
  await expect(page).toHaveURL(/\/profile\/edit$/);
  await expect(page.getByRole("heading", { name: "Edit Profile" })).toBeVisible();
});

authenticatedTest("login activity lists only the signed-in account's records", async ({ page, accounts }) => {
  const { owner, visitor, admin } = accounts;
  const sentinels = await admin.from("login_history").insert([
    { user_id: owner.id, city: "My fixture city", country: "Test country" },
    { user_id: visitor.id, city: "Other fixture city", country: "Test country" },
  ]);
  if (sentinels.error) throw sentinels.error;
  await signIn(page, owner);
  await page.goto("/login-activity");
  await expect(page.getByRole("heading", { name: "Login Activity" })).toBeVisible();
  await expect(page.getByText("My fixture city, Test country")).toBeVisible();
  await expect(page.getByText(/Other fixture city/)).toHaveCount(0);
});

authenticatedTest("manual onboarding rejects a taken username and saves an available one", async ({ page, accounts }) => {
  const { owner, visitor, admin } = accounts;
  const taken = `fixture_${visitor.id.slice(0, 8)}`;
  const free = `fixture_${owner.id.slice(0, 8)}`;
  const named = await admin.from("profiles").update({ username: taken }).eq("id", visitor.id);
  if (named.error) throw named.error;
  const removed = await admin.from("profiles").delete().eq("id", owner.id);
  if (removed.error) throw removed.error;

  await page.route("https://**/*", route => route.abort("blockedbyclient"));
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.locator("form").getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL("/onboarding");
  const username = page.getByPlaceholder("username", { exact: true });
  await page.getByPlaceholder("Jane Doe").fill("Synthetic onboarding profile");
  await page.getByPlaceholder(/Full Stack Developer/).fill("Synthetic developer");
  await username.fill(taken);
  await expect(page.getByText(/Username is taken/)).toBeVisible();
  await page.getByRole("button", { name: "Complete Profile" }).click();
  await expect(page.getByText("Username is taken. Please choose another one.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL("/onboarding");
  await username.fill(free);
  await expect(page.getByText(/Username is available/)).toBeVisible();
  await page.getByRole("button", { name: "Complete Profile" }).click();
  await expect(page).toHaveURL(`/profile/${free}`);
  const saved = await admin.from("profiles").select("username").eq("id", owner.id).single();
  if (saved.error) throw saved.error;
  expect(saved.data.username).toBe(free);
});

test("a stale browser session with a revoked refresh token returns to sign-in", async ({ page }) => {
  const serviceKey = process.env.TECHMON_TEST_SERVICE_KEY;
  if (!serviceKey) throw new Error("Missing local TechMon service role key");
  const admin = createClient(localApi, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `expired-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data: account, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  try {
    await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.locator("form").getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/profile\/expired-/);

    const session = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.startsWith("sb-") && name.endsWith("-auth-token"));
      const stored = key && localStorage.getItem(key);
      if (!key || !stored) throw new Error("Browser session missing");
      const { access_token, refresh_token } = JSON.parse(stored);
      return { key, accessToken: access_token as string, refreshToken: refresh_token as string };
    });
    const revoked = await admin.auth.admin.signOut(session.accessToken, "global");
    if (revoked.error) throw revoked.error;

    const anonKey = process.env.TECHMON_TEST_ANON_KEY;
    if (!anonKey) throw new Error("Missing local TechMon anonymous key");
    const refresh = await page.request.post(`${localApi}/auth/v1/token?grant_type=refresh_token`, {
      headers: { apikey: anonKey },
      data: { refresh_token: session.refreshToken },
    });
    expect(refresh.status()).toBeGreaterThanOrEqual(400);
    expect(refresh.status()).toBeLessThan(500);
    await page.addInitScript((key) => {
      if (location.pathname !== "/profile/edit") return;
      const stored = localStorage.getItem(key);
      if (!stored) return;
      // Expire the cached session just before the protected page initializes the Auth client.
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(stored), expires_at: 1 }));
    }, session.key);
    await page.goto("/profile/edit");
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    const result = await admin.auth.admin.deleteUser(account.user.id);
    if (result.error) throw result.error;
  }
});
