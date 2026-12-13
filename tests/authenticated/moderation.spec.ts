import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("an admin can ban and restore another account from the dashboard", async ({ page, accounts }) => {
  const { owner, visitor, admin } = accounts;
  const role = await admin.from("profiles").update({ is_admin: true }).eq("id", owner.id).select("id").single();
  if (role.error) throw role.error;
  await signIn(page, owner);
  await page.goto("/admin");
  const users = page.getByRole("navigation").getByRole("button", { name: /^Users/ });
  const target = page.getByRole("row").filter({ hasText: `@${visitor.username}` });
  await users.click();
  await page.once("dialog", dialog => dialog.accept());
  await target.getByRole("button", { name: "Ban", exact: true }).click();
  await expect(target.getByRole("button", { name: "Unban", exact: true })).toBeVisible();
  await page.reload();
  await users.click();
  await expect(target.getByRole("button", { name: "Unban", exact: true })).toBeVisible();
  await page.once("dialog", dialog => dialog.accept());
  await target.getByRole("button", { name: "Unban", exact: true }).click();
  await expect(target.getByRole("button", { name: "Ban", exact: true })).toBeVisible();
  const restored = await admin.from("profiles").select("is_banned").eq("id", visitor.id).single();
  if (restored.error) throw restored.error;
  expect(restored.data.is_banned).toBe(false);
});

test("a report stays pending after a failed dismissal and can be retried by an admin", async ({
  page, browser, baseURL, viewport, hasTouch, accounts,
}) => {
  test.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const role = await admin.from("profiles").update({ is_admin: true }).eq("id", owner.id).select("id").single();
  if (role.error) throw role.error;
  const post = await admin.from("posts").insert({
    user_id: owner.id, content: `Synthetic report target ${randomUUID()}`, type: "note",
  }).select("id").single();
  if (post.error) throw post.error;

  const reporterContext = await browser.newContext({ baseURL, viewport, hasTouch });
  try {
    const reporter = await reporterContext.newPage();
    await Promise.all([signIn(page, owner), signIn(reporter, visitor)]);
    await reporter.goto("/admin");
    await expect(reporter).toHaveURL("/");
    await reporter.goto(`/post/${post.data.id}`);
    await reporter.getByRole("button", { name: "Post options" }).click();
    await reporter.getByRole("button", { name: /Report/ }).click();
    await reporter.getByRole("button", { name: "It's spam" }).click();
    await reporter.getByRole("button", { name: "Submit Report" }).click();
    await expect(reporter.getByText("Thanks for reporting", { exact: true })).toBeVisible();

    const report = await admin.from("reports").select("id,status")
      .match({ target_id: post.data.id, reporter_id: visitor.id }).single();
    if (report.error) throw report.error;
    expect(report.data.status).toBe("pending");
    const reportId = report.data.id as string;
    await page.goto("/admin");
    await expect(page.getByText("Admin Console", { exact: true })).toBeVisible();
    await page.getByRole("navigation").getByRole("button", { name: /^Reports/ }).click();
    const item = page.getByRole("article", { name: `Report #${reportId.slice(0, 8)}` });
    await expect(item).toBeVisible();
    const write = "http://127.0.0.1:41421/rest/v1/reports?*";
    await page.route(write, (route) => route.request().method() === "PATCH" ? route.abort("connectionfailed") : route.fallback());
    await item.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not dismiss the report." })).toBeVisible();
    await expect(item).toBeVisible();

    await page.unroute(write);
    await item.getByRole("button", { name: "Dismiss" }).click();
    await expect(item).toHaveCount(0);
    await page.getByRole("button", { name: "dismissed", exact: true }).click();
    await expect(item).toBeVisible();
    const dismissed = await admin.from("reports").select("status").eq("id", reportId).single();
    if (dismissed.error) throw dismissed.error;
    expect(dismissed.data.status).toBe("dismissed");
  } finally {
    await reporterContext.close();
  }
});

test("report resolution surfaces a failed delete or status update and can safely retry", async ({ page, accounts }) => {
  test.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const role = await admin.from("profiles").update({ is_admin: true }).eq("id", owner.id).select("id").single();
  if (role.error) throw role.error;
  const post = await admin.from("posts").insert({
    user_id: visitor.id, content: "Synthetic reported post", type: "note",
  }).select("id").single();
  if (post.error) throw post.error;
  const report = await admin.from("reports").insert({
    reporter_id: owner.id, target_id: post.data.id, target_type: "post", reason: "spam",
  }).select("id").single();
  if (report.error) throw report.error;

  await signIn(page, owner);
  await page.goto("/admin");
  await page.getByRole("navigation").getByRole("button", { name: /^Reports/ }).click();
  const item = page.getByRole("article", { name: `Report #${report.data.id.slice(0, 8)}` });
  await expect(item).toBeVisible();

  async function failNextWrite(table: string, method: string, targetId: string) {
    const matches = (url: URL) => url.pathname === `/rest/v1/${table}` && url.searchParams.get("id") === `eq.${targetId}`;
    await page.route(matches, async route => {
      if (route.request().method() === method) {
        await page.unroute(matches);
        await route.fulfill({ status: 400, json: { message: "Synthetic write failure" } });
        return;
      }
      await route.fallback();
    });
  }

  async function resolveReport() {
    page.once("dialog", dialog => dialog.accept());
    await item.getByRole("button", { name: "Delete", exact: true }).click();
  }

  async function checkRows(postCount: number, status: string) {
    const target = await admin.from("posts").select("id").eq("id", post.data!.id);
    if (target.error) throw target.error;
    expect(target.data).toHaveLength(postCount);
    const saved = await admin.from("reports").select("status").eq("id", report.data!.id).single();
    if (saved.error) throw saved.error;
    expect(saved.data.status).toBe(status);
  }

  await failNextWrite("posts", "DELETE", post.data.id);
  await resolveReport();
  await expect(page.getByRole("alert").filter({ hasText: "Could not delete the reported post." })).toBeVisible();
  await expect(item).toBeVisible();
  await checkRows(1, "pending");

  await failNextWrite("reports", "PATCH", report.data.id);
  await resolveReport();
  await expect(page.getByRole("alert").filter({ hasText: "Could not mark the report reviewed." })).toBeVisible();
  await expect(item).toBeVisible();
  await checkRows(0, "pending");

  await resolveReport();
  await expect(item).toHaveCount(0);
  await checkRows(0, "reviewed");
});
