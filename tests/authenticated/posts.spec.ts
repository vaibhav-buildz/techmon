import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("a code post renders its language and copies the original snippet", async ({ page, accounts }) => {
  const { owner, visitor, admin } = accounts;
  const snippet = "function demo() {\n  return 'fixture';\n}";
  const post = await admin.from("posts").insert({
    user_id: owner.id, type: "code", code_lang: "javascript", content: snippet,
  }).select("id").single();
  if (post.error) throw post.error;
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value: string) => sessionStorage.setItem("copied-snippet", value) },
    });
  });
  await signIn(page, visitor);
  await page.goto(`/post/${post.data.id}`);
  await expect(page.getByText("javascript", { exact: true })).toBeVisible();
  await expect(page.locator("pre code")).toHaveText(snippet);
  await page.getByRole("button", { name: "Copy code", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Code copied" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("copied-snippet"))).toBe(snippet);
});

test("a note supports interaction, private bookmarks, archiving and removal", async ({
  page, browser, baseURL, viewport, hasTouch, accounts,
}) => {
  test.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const visitorContext = await browser.newContext({ baseURL, viewport, hasTouch });
  page.on("dialog", (dialog) => dialog.accept());
  try {
    const visitorPage = await visitorContext.newPage();
    await Promise.all([signIn(page, owner), signIn(visitorPage, visitor)]);

    if (hasTouch) {
      await page.getByRole("button", { name: "Create", exact: true }).click();
    } else {
      await page.getByRole("button", { name: "Post", exact: true }).click();
    }
    await page.getByRole("button", { name: /Note Text & color canvas/ }).click();
    const content = `Synthetic note ${randomUUID()}`;
    const note = page.getByPlaceholder("What's on your mind?");
    await note.fill(content);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Create Post" })).toHaveCount(0);
    const created = await admin.from("posts").select("id").match({ user_id: owner.id, content }).single();
    if (created.error) throw created.error;
    const postId = created.data.id;
    const path = `/post/${postId}`;

    await visitorPage.goto(path);
    await expect(visitorPage.getByText(content, { exact: true })).toBeVisible();
    await visitorPage.getByRole("button", { name: "Like post" }).click();
    await expect(visitorPage.getByRole("button", { name: "Unlike post" })).toBeVisible();
    await visitorPage.getByPlaceholder("Add a comment...").fill("Synthetic visitor comment");
    await visitorPage.getByRole("button", { name: "Send comment" }).click();
    await expect(visitorPage.getByText("Synthetic visitor comment", { exact: true })).toBeVisible();

    await visitorPage.getByRole("button", { name: "Post options" }).click();
    await expect(visitorPage.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await visitorPage.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => {
      const saved = await admin.from("saved_posts").select("user_id").eq("post_id", postId);
      if (saved.error) throw saved.error;
      return saved.data;
    }).toEqual([{ user_id: visitor.id }]);
    await visitorPage.reload();
    await visitorPage.getByRole("button", { name: "Post options" }).click();
    await visitorPage.getByRole("button", { name: "Unsave", exact: true }).click();
    await expect.poll(async () => {
      const saved = await admin.from("saved_posts").select("user_id").eq("post_id", postId);
      if (saved.error) throw saved.error;
      return saved.data;
    }).toEqual([]);

    await page.goto(path);
    await expect(page.getByText("Synthetic visitor comment", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Post options" }).click();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const revision = `Edited ${content}`;
    await page.getByPlaceholder("What's on your mind?").fill(revision);
    await page.getByRole("button", { name: "Save Changes", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save Changes", exact: true })).toHaveCount(0);
    await visitorPage.reload();
    await expect(visitorPage.getByText(revision, { exact: true })).toBeVisible();

    async function changeArchive(name: "Archive" | "Unarchive", confirmed: string) {
      await page.goto(path);
      await page.getByRole("button", { name: "Post options" }).click();
      const dialog = page.waitForEvent("dialog");
      await page.getByRole("button", { name, exact: true }).click();
      expect((await dialog).message()).toBe(confirmed);
    }

    await changeArchive("Archive", "Post archived");
    await visitorPage.reload();
    await expect(visitorPage.getByRole("heading", { name: "Post not found." })).toBeVisible();
    await changeArchive("Unarchive", "Post restored");
    await visitorPage.reload();
    await expect(visitorPage.getByText(revision, { exact: true })).toBeVisible();

    await page.goto(path);
    await page.getByRole("button", { name: "Post options" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Delete Post?" })).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect.poll(async () => {
      const remaining = await admin.from("posts").select("id").eq("id", postId);
      if (remaining.error) throw remaining.error;
      return remaining.data;
    }).toEqual([]);
    await visitorPage.reload();
    await expect(visitorPage.getByRole("heading", { name: "Post not found." })).toBeVisible();
  } finally {
    await visitorContext.close();
  }
});

test("nested comment replies persist across accounts and disappear when their parent is deleted", async ({
  page, browser, baseURL, viewport, hasTouch, accounts,
}) => {
  test.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const post = await admin.from("posts").insert({
    user_id: owner.id, content: "Synthetic threaded discussion", type: "note", background: "bg-white",
  }).select("id").single();
  if (post.error) throw post.error;

  const postId = post.data.id;
  const path = `/post/${postId}`;
  const visitorContext = await browser.newContext({ baseURL, viewport, hasTouch });
  const root = "Question about the example";
  const reply = "A reply from the author";
  const nested = "A follow-up to that reply";
  try {
    const reader = await visitorContext.newPage();
    await Promise.all([signIn(page, owner), signIn(reader, visitor)]);
    await reader.goto(path);
    await reader.getByPlaceholder("Add a comment...").fill(root);
    await reader.getByRole("button", { name: "Send comment" }).click();
    await expect(reader.getByText(root, { exact: true })).toBeVisible();

    await page.goto(path);
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    const authorReply = page.getByPlaceholder(/^Replying to /);
    await authorReply.fill(reply);
    await authorReply.press("Enter");
    await expect(page.getByText(reply, { exact: true })).toBeVisible();

    await reader.reload();
    const showReply = reader.getByRole("button", { name: "View 1 reply", exact: true });
    await showReply.click();
    const replyButtons = reader.getByRole("button", { name: "Reply", exact: true });
    await expect(replyButtons).toHaveCount(2);
    await replyButtons.last().click();
    const nestedReply = reader.getByPlaceholder(/^Replying to /);
    await nestedReply.fill(nested);
    await nestedReply.press("Enter");
    await expect(reader.getByText(nested, { exact: true })).toBeVisible();

    const rows = await admin.from("comments").select("id,user_id,content,parent_comment_id").eq("post_id", postId);
    if (rows.error) throw rows.error;
    const rootRow = rows.data.find(row => row.content === root);
    const replyRow = rows.data.find(row => row.content === reply);
    expect(rootRow).toMatchObject({ user_id: visitor.id, parent_comment_id: null });
    expect(replyRow).toMatchObject({ user_id: owner.id, parent_comment_id: rootRow?.id });
    const nestedRow = rows.data.find(row => row.content === nested);
    expect(nestedRow).toMatchObject({ user_id: visitor.id, parent_comment_id: replyRow?.id });
    expect(rows.data).toHaveLength(3);

    await page.reload();
    const collapsed = page.getByRole("button", { name: "View 1 reply", exact: true });
    await collapsed.click();
    await collapsed.click();
    await expect(page.getByText(nested, { exact: true })).toBeVisible();

    const likeButtons = page.getByRole("button", { name: "Like comment", exact: true });
    await expect(likeButtons).toHaveCount(3);
    await likeButtons.last().click();
    const unlike = page.getByRole("button", { name: "Unlike comment", exact: true });
    await expect(unlike).toBeVisible();
    const likes = await admin.from("comment_likes").select("user_id").eq("comment_id", nestedRow?.id);
    if (likes.error) throw likes.error;
    expect(likes.data).toEqual([{ user_id: owner.id }]);
    await unlike.click();
    await expect(unlike).toHaveCount(0);

    await page.getByRole("button", { name: "More options", exact: true }).first().click();
    await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Report", exact: true })).toBeVisible();

    reader.once("dialog", dialog => dialog.accept());
    await reader.getByRole("button", { name: "More options", exact: true }).first().click();
    await reader.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(reader.getByText(root, { exact: true })).toHaveCount(0);
    await expect(reader.getByText(nested, { exact: true })).toHaveCount(0);
    const remaining = await admin.from("comments").select("id").eq("post_id", postId);
    if (remaining.error) throw remaining.error;
    expect(remaining.data).toEqual([]);
  } finally {
    await visitorContext.close();
  }
});
