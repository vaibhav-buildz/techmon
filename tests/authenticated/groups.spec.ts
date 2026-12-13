import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn, test as accountTest } from "./fixtures";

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

accountTest("the group directory allows public joins and hides private groups", async ({
  page, browser, baseURL, viewport, hasTouch, accounts,
}) => {
  accountTest.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const visitorContext = await browser.newContext({ baseURL, viewport, hasTouch });
  try {
    const visitorPage = await visitorContext.newPage();
    await Promise.all([signIn(page, owner), signIn(visitorPage, visitor)]);
    await page.goto("/groups");

    async function createGroup(name: string, isPrivate: boolean) {
      await page.getByRole("button", { name: "Create Group", exact: true }).click();
      const nameInput = page.getByPlaceholder("e.g. Frontend Engineers Guild");
      await nameInput.fill(name);
      if (isPrivate) {
        const privacy = page.getByRole("checkbox", { name: "Private group" });
        await privacy.press("Space");
        await expect(privacy).toBeChecked();
      }
      await page.locator("form").getByRole("button", { name: "Create Group", exact: true }).click();
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      const created = await admin.from("groups").select("id").match({ created_by: owner.id, name }).single();
      if (created.error) throw created.error;
      return created.data.id;
    }

    const slug = randomUUID();
    const publicName = `Public community ${slug}`;
    const privateName = `Private community ${slug}`;
    const publicId = await createGroup(publicName, false);
    const privateId = await createGroup(privateName, true);
    await visitorPage.goto("/groups");
    const search = visitorPage.getByPlaceholder("Search groups by name or topic tag...");
    await search.fill(slug);
    await expect(visitorPage.getByRole("heading", { name: publicName, exact: true })).toBeVisible();
    await expect(visitorPage.getByRole("heading", { name: privateName, exact: true })).toHaveCount(0);
    await visitorPage.goto(`/groups/${privateId}`);
    await expect(visitorPage.getByRole("heading", { name: "Group Not Found" })).toBeVisible();
    await visitorPage.goto(`/groups/${publicId}`);
    await visitorPage.getByRole("button", { name: "Join Group", exact: true }).click();
    await expect(visitorPage.getByRole("button", { name: "Leave Group", exact: true })).toBeVisible();
    const membership = await admin.from("group_members").select("role")
      .match({ user_id: visitor.id, group_id: publicId }).single();
    if (membership.error) throw membership.error;
    expect(membership.data.role).toBe("member");
  } finally {
    await visitorContext.close();
  }
});
