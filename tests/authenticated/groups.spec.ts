import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("a group member can leave and the UI reflects the persisted membership", async ({ page }) => {
  const serviceKey = process.env.TECHMON_TEST_SERVICE_KEY;
  if (!serviceKey) throw new Error("Missing local TechMon service role key");
  const admin = createClient("http://127.0.0.1:41421", serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const users: string[] = [];

  async function createAccount() {
    const email = `groups-${randomUUID()}@example.test`;
    const password = randomUUID();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    users.push(data.user.id);
    return { id: data.user.id, email, password };
  }

  try {
    const owner = await createAccount();
    const member = await createAccount();
    const { data: group, error: groupError } = await admin.from("groups").insert({
      name: "Synthetic browser group", created_by: owner.id, is_private: false,
    }).select("id").single();
    if (groupError) throw groupError;
    const { error: membershipError } = await admin.from("group_members").insert({
      group_id: group.id, user_id: member.id, role: "member",
    });
    if (membershipError) throw membershipError;

    await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(member.email);
    await page.getByLabel("Password", { exact: true }).fill(member.password);
    await page.locator("form").getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/profile\/groups-/);
    await page.goto(`/groups/${group.id}`);

    await page.getByRole("button", { name: "Leave Group" }).click();
    await expect(page.getByRole("button", { name: "Join Group" })).toBeVisible();
    const { data, error } = await admin.from("group_members").select("user_id")
      .match({ group_id: group.id, user_id: member.id });
    if (error) throw error;
    expect(data).toEqual([]);
  } finally {
    for (const id of users) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
    }
  }
});
