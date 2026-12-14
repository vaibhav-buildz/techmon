import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn, test as accountTest } from "./fixtures";

test("a direct message reaches the recipient live and is marked read", async ({ page: senderPage, browser, baseURL, viewport, hasTouch }) => {
  const serviceKey = process.env.TECHMON_TEST_SERVICE_KEY;
  if (!serviceKey) throw new Error("Missing local TechMon service role key");
  const admin = createClient("http://127.0.0.1:41421", serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const users: string[] = [];
  const recipientContext = await browser.newContext({ baseURL, viewport, hasTouch });

  async function createAccount() {
    const email = `messages-${randomUUID()}@example.test`;
    const password = randomUUID();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    users.push(data.user.id);
    return { id: data.user.id, email, password };
  }

  async function signIn(page: Page, account: Awaited<ReturnType<typeof createAccount>>) {
    await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    await page.locator("form").getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/profile\/messages-/);
  }

  try {
    const sender = await createAccount();
    const recipient = await createAccount();
    const recipientPage = await recipientContext.newPage();
    await Promise.all([signIn(senderPage, sender), signIn(recipientPage, recipient)]);

    await senderPage.goto(recipientPage.url());
    await senderPage.getByRole("button", { name: "Message", exact: true }).click();
    await expect(senderPage).toHaveURL(/\/messages\?conversation=/);
    const conversationId = new URL(senderPage.url()).searchParams.get("conversation");
    expect(conversationId).toBeTruthy();

    let subscribed = false;
    let paused = false;
    let disconnect: (() => Promise<void>) | undefined;
    await recipientPage.routeWebSocket("ws://127.0.0.1:41421/realtime/v1/websocket*", (socket) => {
      if (paused) return socket.close({ code: 1012 });
      const server = socket.connectToServer();
      disconnect = async () => {
        await socket.close({ code: 1012 });
        await server.close();
      };
    });
    recipientPage.on("websocket", (socket) => {
      if (new URL(socket.url()).pathname !== "/realtime/v1/websocket") return;
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload !== "string") return;
        // Supabase Realtime's Phoenix v2 JSON frame is [join ref, ref, topic, event, body].
        const [, , topic, event, body] = JSON.parse(payload);
        if (topic === "realtime:messages-channel" && event === "system"
          && body?.extension === "postgres_changes" && body.status === "ok") {
          subscribed = true;
        }
      });
    });
    await recipientPage.goto(senderPage.url());
    await expect(recipientPage.getByPlaceholder("Type a message...")).toBeVisible();
    await expect.poll(() => subscribed, { timeout: 10_000 }).toBe(true);

    const content = `Live test message ${randomUUID()}`;
    const draft = senderPage.getByPlaceholder("Type a message...");
    const messagesRoute = "http://127.0.0.1:41421/rest/v1/messages?*";
    await senderPage.route(messagesRoute, route => route.request().method() === "POST"
      ? route.fulfill({ status: 400, json: { message: "Synthetic send failure" } })
      : route.fallback());
    await draft.fill(content);
    await senderPage.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(senderPage.getByText("The message could not be sent.", { exact: true })).toBeVisible();
    await expect(draft).toHaveValue(content);
    await expect(recipientPage.getByText(content, { exact: true })).toHaveCount(0);
    await senderPage.unroute(messagesRoute);
    await senderPage.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(recipientPage.getByText(content, { exact: true }).last()).toBeVisible({ timeout: 10_000 });

    await expect.poll(async () => {
      const { data, error } = await admin.from("messages").select("sender_id, read")
        .eq("conversation_id", conversationId).eq("content", content);
      if (error) throw error;
      return data;
    }).toEqual([{ sender_id: sender.id, read: true }]);

    paused = true;
    if (!disconnect) throw new Error("Expected an active Realtime socket");
    await disconnect();
    const missed = `Reconnect test message ${randomUUID()}`;
    const inserted = await admin.from("messages").insert({
      conversation_id: conversationId, sender_id: sender.id, content: missed,
    });
    if (inserted.error) throw inserted.error;
    await expect(recipientPage.getByText(missed, { exact: true })).toHaveCount(0);
    paused = false;
    await expect(recipientPage.getByText(missed, { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(recipientPage.getByText(missed, { exact: true })).toHaveCount(1);
    await expect.poll(async () => {
      const { data, error } = await admin.from("messages").select("read")
        .eq("conversation_id", conversationId).eq("content", missed).single();
      if (error) throw error;
      return data.read;
    }).toBe(true);
  } finally {
    await recipientContext.close();
    for (const id of users) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
    }
  }
});

accountTest("an attachment upload can be retried and removed from the conversation", async ({
  page, browser, baseURL, viewport, hasTouch, accounts,
}) => {
  accountTest.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const recipientContext = await browser.newContext({ baseURL, viewport, hasTouch });
  let mediaPath: string | null = null;
  try {
    const recipient = await recipientContext.newPage();
    await Promise.all([signIn(page, owner), signIn(recipient, visitor)]);
    await page.goto(`/profile/${visitor.username}`);
    await page.getByRole("button", { name: "Message", exact: true }).click();
    await expect(page).toHaveURL(/\/messages\?conversation=/);
    const conversation = new URL(page.url()).searchParams.get("conversation");
    const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlLgAAAAASUVORK5CYII=", "base64");
    await page.locator('input[type="file"][accept^="image/"]').setInputFiles({
      name: "synthetic.png", mimeType: "image/png", buffer: image,
    });
    await expect(page.getByRole("img", { name: "Preview", exact: true })).toBeVisible();
    const composer = page.getByPlaceholder("Type a message...");
    await composer.fill("Local attachment fixture");
    const upload = `http://127.0.0.1:41421/storage/v1/object/messages/${owner.id}/*`;
    await page.route(upload, (route) => route.abort("connectionfailed"));
    const send = page.getByRole("button", { name: "Send message", exact: true });
    const uploadError = page.getByRole("alert").filter({ hasText: "Attachment upload failed. Try sending it again." });
    await send.click();
    await expect(uploadError).toBeVisible();
    await expect(composer).toHaveValue("Local attachment fixture");
    await expect(page.getByRole("img", { name: "Preview", exact: true })).toBeVisible();
    const failed = await admin.from("messages").select("id").eq("conversation_id", conversation);
    if (failed.error) throw failed.error;
    expect(failed.data).toEqual([]);

    await page.unroute(upload);
    const messagesRoute = "http://127.0.0.1:41421/rest/v1/messages?*";
    const removal = "http://127.0.0.1:41421/storage/v1/object/messages";
    await page.route(messagesRoute, route => route.request().method() === "POST"
      ? route.fulfill({ status: 400, json: { message: "Synthetic message insert rejection" } })
      : route.fallback());
    await page.route(removal, route => route.request().method() === "DELETE"
      ? route.abort("connectionfailed")
      : route.fallback());
    await send.click();
    await expect(page.getByRole("alert").filter({ hasText: "The message could not be sent." })).toBeVisible();
    await expect(composer).toHaveValue("Local attachment fixture");
    await expect(page.getByRole("img", { name: "Preview", exact: true })).toBeVisible();
    const orphan = await admin.storage.from("messages").list(owner.id);
    if (orphan.error) throw orphan.error;
    expect(orphan.data).toHaveLength(1);
    mediaPath = `${owner.id}/${orphan.data[0].name}`;

    await page.unroute(removal);
    await page.unroute(messagesRoute);
    await page.reload();
    await expect.poll(async () => (await admin.storage.from("messages").list(owner.id)).data).toEqual([]);
    await page.locator('input[type="file"][accept^="image/"]').setInputFiles({
      name: "synthetic.png", mimeType: "image/png", buffer: image,
    });
    await composer.fill("Local attachment fixture");
    await page.route(messagesRoute, async route => {
      if (route.request().method() !== "POST") return route.fallback();
      const response = await route.fetch({ maxRetries: 0 });
      expect(response.ok()).toBe(true);
      await route.abort("connectionfailed");
    });
    await send.click();
    await expect(uploadError).toHaveCount(0);
    await expect.poll(async () => {
      const row = await admin.from("messages").select("media_url").eq("conversation_id", conversation).maybeSingle();
      if (row.error) throw row.error;
      mediaPath = row.data?.media_url ?? null;
      return mediaPath;
    }).toMatch(new RegExp(`^${owner.id}/`));
    await expect(composer).toHaveValue("");
    await page.unroute(messagesRoute);
    await recipient.goto(page.url());
    const received = recipient.getByRole("img", { name: "Attachment", exact: true });
    await expect(received).toBeVisible();
    await expect.poll(() => received.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

    page.on("dialog", (dialog) => dialog.accept());
    await page.getByTitle("Message options", { exact: true }).click();
    await page.getByRole("button", { name: "Unsend for everyone" }).click();
    await expect(page.getByText("This message was unsent", { exact: true }).last()).toBeVisible();
    await recipient.reload();
    await expect(recipient.getByText("This message was unsent", { exact: true }).last()).toBeVisible();
    await expect(received).toHaveCount(0);
    await expect.poll(async () => {
      const stored = await admin.storage.from("messages").list(owner.id);
      if (stored.error) throw stored.error;
      return stored.data;
    }).toEqual([]);
  } finally {
    await recipientContext.close();
    if (mediaPath) {
      const removed = await admin.storage.from("messages").remove([mediaPath]);
      if (removed.error) throw removed.error;
    }
  }
});

accountTest("message files validate, retain their formats and open for the recipient", async ({
  page, browser, browserName, baseURL, viewport, hasTouch, accounts,
}) => {
  accountTest.setTimeout(90_000);
  const { owner, visitor, admin } = accounts;
  const context = await browser.newContext({ baseURL, viewport, hasTouch });
  const bucket = admin.storage.from("messages");
  try {
    const recipient = await context.newPage();
    await Promise.all([signIn(page, owner), signIn(recipient, visitor)]);
    await page.goto(`/profile/${visitor.username}`);
    await page.getByRole("button", { name: "Message", exact: true }).click();
    await expect(page).toHaveURL(/\/messages\?conversation=/);
    const media = page.locator('input[type="file"][accept^="image/"]');
    const documentPicker = page.locator('input[type="file"][accept^="application/pdf"]');
    const send = page.getByRole("button", { name: "Send message", exact: true });

    await media.setInputFiles({ name: "invalid.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
    await expect(page.getByRole("alert").filter({ hasText: "This attachment format is not supported." })).toBeVisible();
    await documentPicker.setInputFiles({ name: "empty.txt", mimeType: "text/plain", buffer: Buffer.alloc(0) });
    await expect(page.getByRole("alert").filter({ hasText: "This attachment is empty." })).toBeVisible();
    await expect(send).toBeDisabled();

    const name = `synthetic-${"long".repeat(35)}.txt`;
    const contents = "TechMon private attachment fixture";
    await documentPicker.setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(contents) });
    if (hasTouch) await page.setViewportSize({ width: 320, height: 680 });
    const composer = page.getByRole("textbox", { name: "Type a message" });
    await expect(composer).toBeVisible();
    const buttonBounds = await send.boundingBox();
    expect(buttonBounds!.x + buttonBounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await send.click();
    await expect(page.getByRole("button", { name: "Remove attachment" })).toHaveCount(0);

    const extension = browserName === "webkit" ? "mp4" : "webm";
    const video = await readFile(join(process.cwd(), "tests", "authenticated", "assets", `synthetic-clip.${extension}`));
    await media.setInputFiles({ name: `fixture.${extension}`, mimeType: `video/${extension}`, buffer: video });
    await send.click();
    await expect(page.getByRole("button", { name: "Remove attachment" })).toHaveCount(0);

    // A small mono PCM WAV is supported by all three engines.
    const wav = Buffer.alloc(8044);
    wav.write("RIFF", 0);
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(16000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write("data", 36);
    wav.writeUInt32LE(wav.length - 44, 40);
    await media.setInputFiles({ name: "voice.wav", mimeType: "audio/wav", buffer: wav });
    await send.click();
    await expect(page.getByRole("button", { name: "Remove attachment" })).toHaveCount(0);

    await recipient.goto(page.url());
    const download = recipient.getByRole("link", { name: "Download document" });
    await expect(download).toBeVisible();
    const response = await recipient.request.get((await download.getAttribute("href"))!);
    expect(await response.text()).toBe(contents);
    expect(response.headers()["content-disposition"]).toContain(name);
    for (const [tag, label] of [["video", "Video attachment"], ["audio", "Voice note"]]) {
      const player = recipient.locator(`${tag}[aria-label="${label}"]`);
      await expect(player).toBeVisible();
      await expect.poll(() => player.evaluate((element: HTMLMediaElement) => element.duration)).toBeGreaterThan(0);
    }
    const objects = await bucket.list(owner.id);
    if (objects.error) throw objects.error;
    expect(objects.data.map(object => object.name.split(".").at(-1)).sort()).toEqual([extension, "txt", "wav"].sort());
  } finally {
    await context.close();
    const objects = await bucket.list(owner.id);
    if (objects.error) throw objects.error;
    if (objects.data.length) {
      const removed = await bucket.remove(objects.data.map(object => `${owner.id}/${object.name}`));
      if (removed.error) throw removed.error;
    }
  }
});
