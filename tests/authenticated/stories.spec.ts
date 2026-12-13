import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("a follower sees a published story until expiry and can still open its profile highlight", async ({
  page, browser, baseURL, viewport, hasTouch, accounts,
}) => {
  test.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const audience = await browser.newContext({ baseURL, viewport, hasTouch });
  const name = `Story${owner.id.slice(0, 8)}`;
  try {
    const profile = await admin.from("profiles").update({ name }).eq("id", owner.id).select("id").single();
    if (profile.error) throw profile.error;
    const follow = await admin.from("follows").insert({ follower_id: visitor.id, following_id: owner.id });
    if (follow.error) throw follow.error;

    const viewer = await audience.newPage();
    await Promise.all([signIn(page, owner), signIn(viewer, visitor)]);
    await page.goto("/");
    await page.getByRole("button", { name: "Add story" }).click();
    await page.locator('input[type="file"][accept="image/*,video/*"]').setInputFiles({
      name: "synthetic-story.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlLgAAAAASUVORK5CYII=", "base64"),
    });
    const publish = page.getByRole("button", { name: "Share to Story" });
    await publish.click();
    await expect(publish).toHaveCount(0);

    const stored = await admin.from("stories").select("id, expires_at").eq("user_id", owner.id).single();
    if (stored.error) throw stored.error;
    expect(Date.parse(stored.data.expires_at)).toBeGreaterThan(Date.now());

    await viewer.goto("/");
    const story = viewer.getByRole("button", { name: new RegExp(name) });
    await story.click();
    const image = viewer.getByRole("img", { name: "Story", exact: true });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    await expect.poll(async () => {
      const views = await admin.from("story_views").select("viewer_id")
        .match({ story_id: stored.data.id, viewer_id: visitor.id });
      if (views.error) throw views.error;
      return views.data;
    }).toEqual([{ viewer_id: visitor.id }]);

    const expired = await admin.from("stories").update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", stored.data.id).select("id").single();
    if (expired.error) throw expired.error;
    await viewer.reload();
    await expect(viewer.getByRole("button", { name: "Add story" })).toBeVisible();
    await expect(story).toHaveCount(0);

    const profilePath = `/profile/${owner.username}`;
    const highlight = "Pinned story";
    await page.goto(profilePath);
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByPlaceholder("e.g. Travel, Coding, Events...").fill(highlight);
    await page.getByRole("button", { name: "Expired", exact: true }).click();
    await page.getByRole("button", { name: "Create Highlight", exact: true }).click();
    await expect(page.getByRole("button", { name: highlight, exact: true })).toBeVisible();

    await viewer.goto(profilePath);
    await viewer.getByRole("button", { name: highlight, exact: true }).click();
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  } finally {
    await audience.close();
    const bucket = admin.storage.from("stories");
    const objects = await bucket.list(owner.id);
    if (objects.error) throw objects.error;
    if (objects.data.length > 0) {
      const removed = await bucket.remove(objects.data.map((object) => `${owner.id}/${object.name}`));
      if (removed.error) throw removed.error;
    }
  }
});
