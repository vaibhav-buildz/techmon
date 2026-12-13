import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("photo and video posts use supported uploads and delete their Storage objects", async ({
  page, browser, browserName, baseURL, viewport, hasTouch, accounts,
}) => {
  test.setTimeout(90_000);
  const { owner, visitor, admin } = accounts;
  const readerContext = await browser.newContext({ baseURL, viewport, hasTouch });
  const bucket = admin.storage.from("posts");
  const extension = browserName === "webkit" ? "mp4" : "webm";
  const [image, video] = [
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlLgAAAAASUVORK5CYII=", "base64"),
    await readFile(join(process.cwd(), "tests", "authenticated", "assets", `synthetic-clip.${extension}`)),
  ];

  try {
    const reader = await readerContext.newPage();
    await Promise.all([signIn(page, owner), signIn(reader, visitor)]);
    for (const file of [
      { name: "fixture.png", mimeType: "image/png", buffer: image, mediaType: "image" },
      { name: `fixture.${extension}`, mimeType: `video/${extension}`, buffer: video, mediaType: "video" },
    ]) {
      await page.getByRole("button", { name: hasTouch ? "Create" : "Post", exact: true }).click();
      await page.getByRole("button", { name: /Post Photo or Video/ }).click();
      const input = page.locator('input[type="file"]');
      const submit = page.getByRole("button", { name: "Share", exact: true });

      if (file.mediaType === "image") {
        await input.setInputFiles({
          name: "unsupported.svg", mimeType: "image/svg+xml",
          buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" />'),
        });
        await expect(page.getByRole("alert").filter({ hasText: "Choose a supported photo or video file." })).toBeVisible();
        await expect(submit).toBeDisabled();
      }

      await input.setInputFiles({ name: file.name, mimeType: file.mimeType, buffer: file.buffer });
      const caption = `Synthetic ${file.mediaType} ${randomUUID()}`;
      await page.getByPlaceholder("Add an optional caption...").fill(caption);
      await submit.click();
      await expect(page.getByRole("heading", { name: "Create Post" })).toHaveCount(0);

      const row = await admin.from("posts").select("id,media_url,media_type")
        .match({ user_id: owner.id, content: caption }).single();
      if (row.error) throw row.error;
      expect(row.data.media_type).toBe(file.mediaType);
      const media = new URL(row.data.media_url);
      expect(media.origin).toBe("http://127.0.0.1:41421");
      expect(media.pathname).toContain(`/storage/v1/object/public/posts/${owner.id}/`);
      const path = `/post/${row.data.id}`;
      await reader.goto(path);
      await expect(reader.getByText(caption, { exact: true })).toBeVisible();
      const response = await reader.request.get(media.toString());
      expect(response.ok()).toBe(true);
      expect(await response.body()).toEqual(file.buffer);
      if (file.mediaType === "image") {
        const rendered = reader.getByRole("img", { name: "Post media" });
        await expect(rendered).toBeVisible();
        await expect.poll(() => rendered.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);

        await page.goto(path);
        await page.getByRole("button", { name: "Post options" }).click();
        const archived = page.waitForEvent("dialog");
        page.once("dialog", dialog => dialog.accept());
        await page.getByRole("button", { name: "Archive", exact: true }).click();
        expect((await archived).message()).toBe("Post archived");
        await reader.reload();
        await expect(reader.getByRole("heading", { name: "Post not found." })).toBeVisible();

        await page.goto(path);
        await page.getByRole("button", { name: "Post options" }).click();
        const restored = page.waitForEvent("dialog");
        page.once("dialog", dialog => dialog.accept());
        await page.getByRole("button", { name: "Unarchive", exact: true }).click();
        expect((await restored).message()).toBe("Post restored");
        await reader.reload();
        await expect(rendered).toBeVisible();
      } else {
        const player = reader.locator("video[controls]");
        await expect(player).toHaveAttribute("src", media.toString());
        await expect.poll(() => player.evaluate((element: HTMLVideoElement) => ({
          width: element.videoWidth,
          height: element.videoHeight,
        })), { timeout: 10_000 }).toEqual({ width: 64, height: 64 });
        await player.evaluate((element: HTMLVideoElement) => {
          element.muted = true;
          void element.play().catch(() => {});
        });
        await expect.poll(() => player.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.1);
      }

      await page.goto(path);
      await page.getByRole("button", { name: "Post options" }).click();
      await page.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Delete Post?" })).toBeVisible();
      await page.getByRole("button", { name: "Delete", exact: true }).click();
      await expect.poll(async () => {
        const remaining = await admin.from("posts").select("id").eq("id", row.data.id);
        if (remaining.error) throw remaining.error;
        return remaining.data;
      }).toEqual([]);
      await reader.reload();
      await expect(reader.getByRole("heading", { name: "Post not found." })).toBeVisible();
      const objects = await bucket.list(owner.id);
      if (objects.error) throw objects.error;
      expect(objects.data).toEqual([]);
    }
  } finally {
    await readerContext.close();
    const objects = await bucket.list(owner.id);
    if (objects.error) throw objects.error;
    if (objects.data.length) {
      const removed = await bucket.remove(objects.data.map(object => `${owner.id}/${object.name}`));
      if (removed.error) throw removed.error;
    }
  }
});
