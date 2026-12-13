import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("profile search handles empty results and resolves an @username", async ({ page, accounts }) => {
  const { owner, visitor, admin } = accounts;
  const name = `Search fixture ${owner.id.slice(0, 8)}`;
  const updated = await admin.from("profiles").update({ name }).eq("id", owner.id);
  if (updated.error) throw updated.error;
  await signIn(page, visitor);
  await page.getByRole("button", { name: /search/i }).first().click();
  const search = page.getByPlaceholder("Search developers by name or @username...");
  await search.fill(`absent${owner.id}`);
  await expect(page.getByText(/No results found/)).toBeVisible();
  await search.fill(`@${owner.username}`);
  const result = page.getByRole("button", { name: new RegExp(name) });
  await expect(result).toHaveCount(1);
  await result.click();
  await expect(page).toHaveURL(`/profile/${owner.username}`);
  await expect(search).toHaveCount(0);
});

test("hashtag navigation shows matching public posts and omits archived posts", async ({ page, accounts }) => {
  const { owner, visitor, admin } = accounts;
  const tag = `fixture${owner.id.replaceAll("-", "")}`;
  const fixture = await admin.from("hashtags").insert({ tag }).select("id").single();
  if (fixture.error) throw fixture.error;
  try {
    const posts = await admin.from("posts").insert([
      { user_id: owner.id, type: "note", content: `Visible #${tag}`, archived: false },
      { user_id: owner.id, type: "note", content: `Archived #${tag}`, archived: true },
    ]).select("id");
    if (posts.error) throw posts.error;
    const links = await admin.from("post_hashtags").insert(posts.data.map(({ id }) => ({ post_id: id, hashtag_id: fixture.data.id })));
    if (links.error) throw links.error;
    await signIn(page, visitor);
    await page.goto(`/hashtag/${tag.toUpperCase()}`);
    await expect(page.getByRole("heading", { name: `#${tag}`, exact: true })).toBeVisible();
    await expect(page.getByText("1 post", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: `#${tag}`, exact: true })).toBeVisible();
    await expect(page.getByText(/Archived/)).toHaveCount(0);
    await page.goto(`/hashtag/empty${tag}`);
    await expect(page.getByText("0 posts", { exact: true })).toBeVisible();
  } finally {
    const removed = await admin.from("hashtags").delete().eq("id", fixture.data.id);
    if (removed.error) throw removed.error;
  }
});
