import { expect, test } from "@playwright/test";

const simulatedApi = "http://127.0.0.1:41425";

test.beforeEach(async ({ page }) => {
  await page.route("https://**/*", (route) => route.abort("blockedbyclient"));
  await page.route(`${simulatedApi}/**`, (route) => route.abort("connectionfailed"));
});

test("login, signup and recovery navigation work", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();

  await page.getByRole("link", { name: /^Sign up$/ }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.locator('input[type="email"]')).toBeVisible();

  await page.getByRole("link", { name: /^Log in$/ }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.locator('input[type="email"]')).toBeVisible();
});

test("login rejects a failed network request and restores the form", async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill("qa@example.test");
  await page.locator('input[type="password"]').fill("synthetic-password");
  const submit = page.locator('form button[type="submit"]');
  const authRequest = page.waitForRequest("**/auth/v1/token?grant_type=password");
  await submit.click();
  await authRequest;
  await expect(submit).toBeEnabled();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("login fits the viewport and accepts keyboard focus", async ({ page }) => {
  await page.goto("/login");
  const email = page.getByLabel("Email", { exact: true });
  await email.focus();
  await expect(email).toBeFocused();
  await page.keyboard.press("Tab");
  if (await page.getByRole("link", { name: "Forgot password?" }).evaluate((link) => link === document.activeElement)) {
    await page.keyboard.press("Tab");
  }
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("login and static assets send the baseline security headers", async ({ request }) => {
  for (const path of ["/login", "/favicon.svg"]) {
    const response = await request.head(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()).toMatchObject({
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "strict-origin-when-cross-origin",
    });
    expect(response.headers()).not.toHaveProperty("x-powered-by");
  }
});

for (const [provider, button] of [["google", "Google"], ["github", "GitHub"]]) {
  test(`login starts ${button} OAuth with the current callback origin`, async ({ page, baseURL }) => {
    await page.route((url) => url.pathname === "/auth/v1/authorize", (route) => route.fulfill({
      contentType: "text/plain",
      body: "Synthetic provider endpoint",
    }));
    await page.goto("/login");

    const authorization = page.waitForRequest((request) => new URL(request.url()).pathname === "/auth/v1/authorize");
    await page.getByRole("button", { name: `Sign in with ${button}` }).click();

    const url = new URL((await authorization).url());
    expect(url.origin).toBe(simulatedApi);
    expect(url.searchParams.get("provider")).toBe(provider);
    expect(url.searchParams.get("redirect_to")).toBe(new URL("/auth/callback", baseURL).toString());
  });
}

test("signup explains when email confirmation is required", async ({ page, baseURL }) => {
  await page.route((url) => url.pathname === "/auth/v1/signup", (route) => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: { id: "10000000-0000-0000-0000-000000000001", email: "qa@example.test" },
  }));
  await page.goto("/signup");

  await page.getByLabel("Email", { exact: true }).fill("qa@example.test");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
  const signup = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/auth/v1/signup");
  await page.locator("form").getByRole("button", { name: "Sign Up" }).click();

  const url = new URL((await signup).url());
  expect(url.searchParams.get("redirect_to")).toBe(new URL("/auth/callback", baseURL).toString());
  await expect(page.getByRole("status")).toContainText("Check your inbox");
  await expect(page).toHaveURL(/\/signup$/);
});

test("password recovery requests the reset screen and shows its confirmation", async ({ page, baseURL }) => {
  await page.route((url) => url.pathname === "/auth/v1/recover", (route) => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: {},
  }));
  await page.goto("/forgot-password");
  await page.locator('input[type="email"]').fill("qa@example.test");
  const recovery = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/auth/v1/recover");
  await page.getByRole("button", { name: "Send Reset Link" }).click();

  const url = new URL((await recovery).url());
  expect(url.searchParams.get("redirect_to")).toBe(new URL("/reset-password", baseURL).toString());
  await expect(page.getByText("If an account exists", { exact: false })).toBeVisible();
});
