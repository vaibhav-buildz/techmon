import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("two accounts can switch in one browser without mixing profile ownership", async ({ page, accounts }) => {
  test.setTimeout(60_000);
  const { owner, visitor } = accounts;
  const ownerProfile = `/profile/${owner.username}`;
  const visitorProfile = `/profile/${visitor.username}`;
  const edit = page.getByRole("link", { name: /edit profile/i });

  async function openSwitcher() {
    await page.getByRole("button", { name: "Profile Menu" }).click();
    await page.getByRole("button", { name: "Switch Account", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Switch Account" })).toBeVisible();
  }

  await signIn(page, owner);
  await openSwitcher();
  await page.getByRole("button", { name: "Add Account" }).click();
  await expect(page).toHaveURL("/login");
  await page.getByLabel("Email", { exact: true }).fill(visitor.email);
  await page.getByLabel("Password", { exact: true }).fill(visitor.password);
  await page.locator("form").getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(visitorProfile);
  await expect(edit).toBeVisible();

  await page.goto(ownerProfile);
  await expect(page.getByRole("group", { name: "Profile actions" }).getByRole("button", { name: "Message" })).toBeVisible();
  await expect(edit).toHaveCount(0);
  await page.goto(visitorProfile);
  await openSwitcher();
  await page.getByText(owner.email, { exact: true }).click();
  await expect(page).toHaveURL(ownerProfile);
  await expect(edit).toBeVisible();

  await page.goto(visitorProfile);
  await expect(page.getByRole("group", { name: "Profile actions" }).getByRole("button", { name: "Message" })).toBeVisible();
  await expect(edit).toHaveCount(0);
});

test("profile edits are visible to a visitor and follow changes persist", async ({ page, browser, baseURL, viewport, hasTouch, accounts }) => {
  const { owner, visitor, admin } = accounts;
  const visitorContext = await browser.newContext({ baseURL, viewport, hasTouch });
  try {
    const visitorPage = await visitorContext.newPage();
    await Promise.all([signIn(page, owner), signIn(visitorPage, visitor)]);
    await page.getByRole("link", { name: /edit profile/i }).click();
    const displayName = "Synthetic Builder";
    const headline = "Readiness Test Engineer";
    await page.getByPlaceholder("Jane Doe").fill(displayName);
    await page.getByPlaceholder("e.g. Full Stack Developer | CS Student").fill(headline);
    await page.getByRole("button", { name: "Save Profile" }).click();
    await expect(page).toHaveURL(`/profile/${owner.username}`);
    await expect(page.getByText(headline, { exact: true })).toBeVisible();
    await visitorPage.goto(`/profile/${owner.username}`);
    await expect(visitorPage.getByRole("heading", { name: displayName })).toBeVisible();
    await expect(visitorPage.getByText(headline, { exact: true })).toBeVisible();
    await expect(visitorPage.getByRole("link", { name: /edit profile/i })).toHaveCount(0);

    const profileActions = visitorPage.getByRole("group", { name: "Profile actions" });
    const follow = profileActions.getByRole("button", { name: "Follow", exact: true });
    const following = profileActions.getByRole("button", { name: "Following", exact: true });
    await follow.click();
    await expect(following).toBeVisible();
    await visitorPage.reload();
    await following.click();
    await expect(follow).toBeVisible();
    const relation = await admin.from("follows").select("follower_id")
      .match({ follower_id: visitor.id, following_id: owner.id });
    if (relation.error) throw relation.error;
    expect(relation.data).toEqual([]);
  } finally {
    await visitorContext.close();
  }
});

test("portfolio projects can be created, opened, edited and deleted", async ({ page, accounts }) => {
  const { owner, admin } = accounts;
  await signIn(page, owner);
  await page.getByRole("button", { name: /Projects \(/ }).click();
  await page.getByRole("button", { name: /Add New Project/ }).click();
  const projectTitle = "Synthetic Local Portfolio Project";
  const updatedTitle = "Updated Local Portfolio Project";
  const titleField = page.getByPlaceholder("e.g. Antigravity IDE, DevLogs, Supabase Auth Kit");
  await titleField.fill(projectTitle);
  await page.getByPlaceholder("Describe what the project does, core architecture, and problems solved...")
    .fill("Synthetic project description for the local browser test.");
  await page.getByRole("button", { name: "Create Project", exact: true }).click();
  await page.getByRole("heading", { name: projectTitle, exact: true }).click();
  await expect(page.getByRole("heading", { name: projectTitle, exact: true }).last()).toBeVisible();
  await page.getByTitle("Edit Project", { exact: true }).last().click();
  await titleField.fill(updatedTitle);
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByRole("heading", { name: updatedTitle, exact: true })).toBeVisible();
  await page.getByTitle("Edit Project", { exact: true }).click();
  await page.getByTitle("Delete project", { exact: true }).click();
  await page.getByRole("button", { name: "Confirm Delete", exact: true }).click();
  await expect(page.getByRole("heading", { name: updatedTitle, exact: true })).toHaveCount(0);
  const projects = await admin.from("projects").select("id").eq("user_id", owner.id);
  if (projects.error) throw projects.error;
  expect(projects.data).toEqual([]);
});
