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
