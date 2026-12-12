import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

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
    await senderPage.getByPlaceholder("Type a message...").fill(content);
    await senderPage.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(recipientPage.getByText(content, { exact: true }).last()).toBeVisible({ timeout: 10_000 });

    await expect.poll(async () => {
      const { data, error } = await admin.from("messages").select("sender_id, read")
        .eq("conversation_id", conversationId).eq("content", content);
      if (error) throw error;
      return data;
    }).toEqual([{ sender_id: sender.id, read: true }]);
  } finally {
    await recipientContext.close();
    for (const id of users) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
    }
  }
});
