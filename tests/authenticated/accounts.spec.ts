import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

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
  } finally {
    await admin.auth.admin.deleteUser(data.user.id);
  }
});
