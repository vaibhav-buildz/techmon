import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("Following and Explore paginate without repeating posts after a concurrent insert", async ({ page, accounts }) => {
  test.setTimeout(60_000);
  const { admin, owner, visitor } = accounts;
  const prefix = `Feed ${randomUUID()}`;
  const timestamp = new Date().toISOString();
  const notes = Array.from({ length: 54 }, (_, index) => ({
    id: randomUUID(),
    user_id: owner.id,
    content: `${prefix} ${index}`,
    type: "note",
    background: "bg-white",
    archived: false,
    created_at: index < 28 ? timestamp : null,
  }));
  const archived = `${prefix} archived`;
  const outside = `${prefix} outside`;
  const newer = `${prefix} newer`;
  const followed = await admin.from("follows").insert({ follower_id: visitor.id, following_id: owner.id });
  if (followed.error) throw followed.error;
  const seeded = await admin.from("posts").insert([
    ...notes,
    { ...notes[0], id: randomUUID(), content: archived, archived: true },
    { ...notes[0], id: randomUUID(), content: outside, user_id: visitor.id },
  ]);
  if (seeded.error) throw seeded.error;

  const ordered = notes.sort((a, b) =>
    Number(b.created_at !== null) - Number(a.created_at !== null) || b.id.localeCompare(a.id)
  ).map(post => post.content);
  const cards = page.getByText(new RegExp(`^${prefix} \\d+$`));
  const more = page.getByRole("button", { name: "Load more posts", exact: true });
  await signIn(page, visitor);
  await page.goto("/");
  await expect(cards).toHaveText(ordered.slice(0, 24));

  const inserted = await admin.from("posts").insert({
    ...notes[0],
    id: randomUUID(),
    content: newer,
    created_at: new Date(Date.now() + 5_000).toISOString(),
  });
  if (inserted.error) throw inserted.error;

  await page.route(url => url.pathname === "/rest/v1/posts" && url.searchParams.has("or"),
    route => route.fulfill({ status: 400, json: { message: "Synthetic page request failure" } }), { times: 1 });
  await more.click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not load more posts." })).toBeVisible();
  await expect(cards).toHaveText(ordered.slice(0, 24));
  await page.getByRole("button", { name: "Retry loading posts" }).click();
  await expect(cards).toHaveText(ordered.slice(0, 48));
  await more.click();
  await expect(cards).toHaveText(ordered);
  await expect(more).toHaveCount(0);
  for (const text of [newer, archived, outside]) {
    await expect(page.getByText(text, { exact: true })).toHaveCount(0);
  }

  await page.reload();
  await expect(page.getByText(newer, { exact: true })).toBeVisible();

  // Explore shares the same ordering and cursor, but uses the public post scope.
  const feedResponse = () => page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === "/rest/v1/posts" && url.searchParams.get("limit") === "25" && response.ok();
  });
  const firstResponse = feedResponse();
  await page.goto("/feed");
  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  const first: { id: string }[] = await (await firstResponse).json();
  const nextResponse = feedResponse();
  await more.click();
  const next: { id: string }[] = await (await nextResponse).json();
  expect(first).toHaveLength(25);
  expect(next.length).toBeGreaterThan(0);
  const displayedIds = new Set(first.slice(0, 24).map(post => post.id));
  expect(next.some(post => displayedIds.has(post.id))).toBe(false);
  await expect(page.getByText(archived, { exact: true })).toHaveCount(0);
});
