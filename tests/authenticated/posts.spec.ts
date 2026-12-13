import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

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
