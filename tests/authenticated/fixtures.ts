import { randomUUID } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const apiUrl = "http://127.0.0.1:41421";
type Account = { id: string; email: string; password: string; username: string };

function localAdmin(serviceKey: string) {
  return createClient(apiUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const test = base.extend<{
  accounts: { owner: Account; visitor: Account; admin: ReturnType<typeof localAdmin> };
}>({
  accounts: async ({}, provideAccounts) => {
    const serviceKey = process.env.TECHMON_TEST_SERVICE_KEY;
    if (!serviceKey) throw new Error("Missing local TechMon service role key");
    const admin = localAdmin(serviceKey);
    const ids: string[] = [];

    async function createAccount(): Promise<Account> {
      const email = `profile-${randomUUID()}@example.test`;
      const password = randomUUID();
      const registered = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (registered.error) throw registered.error;
      const id = registered.data.user.id;
      ids.push(id);
      const profile = await admin.from("profiles").select("username").eq("id", id).single();
      if (profile.error) throw profile.error;
      return { id, email, password, username: profile.data.username };
    }

    try {
      await provideAccounts({ owner: await createAccount(), visitor: await createAccount(), admin });
    } finally {
      // Cross-account threads and messages can cascade through both accounts.
      const errors: Error[] = [];
      for (const id of ids) {
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) errors.push(error);
      }
      if (errors.length) throw new AggregateError(errors, "Could not remove local test accounts");
    }
  },
});

export async function signIn(page: Page, account: Account) {
  await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.locator("form").getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(`/profile/${account.username}`);
}
