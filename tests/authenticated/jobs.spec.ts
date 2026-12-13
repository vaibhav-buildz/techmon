import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { signIn, test } from "./fixtures";

test("a poster can manage a listing and review a visitor's application", async ({
  page, browser, baseURL, viewport, hasTouch, accounts,
}) => {
  test.setTimeout(60_000);
  const { owner, visitor, admin } = accounts;
  const visitorContext = await browser.newContext({ baseURL, viewport, hasTouch });
  try {
    const applicantPage = await visitorContext.newPage();
    await Promise.all([signIn(page, owner), signIn(applicantPage, visitor)]);
    await page.goto("/jobs");
    await page.getByRole("button", { name: "Post a Job", exact: true }).click();
    const title = `Synthetic engineer ${randomUUID()}`;
    const titleInput = page.getByPlaceholder("e.g. Senior Frontend Engineer, ML Intern");
    await titleInput.fill(title);
    await page.getByPlaceholder("e.g. Stripe, DeepMind, Vercel").fill("Synthetic Local Jobs");
    await page.getByPlaceholder("Describe the role, responsibilities, team environment...")
      .fill("A fixture for the local job application workflow.");
    await page.getByRole("button", { name: "Post Listing", exact: true }).click();
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();

    const listing = await admin.from("job_listings").select("id").match({ title, posted_by: owner.id }).single();
    if (listing.error) throw listing.error;
    const jobId = listing.data.id;
    await applicantPage.goto("/jobs");
    const filter = applicantPage.getByPlaceholder("Filter by title, company, or city...");
    const card = applicantPage.getByRole("heading", { name: title, exact: true });
    await expect(card).toBeVisible();
    await filter.fill("Unmatched job search");
    await expect(card).toHaveCount(0);
    await filter.fill(title);
    await card.click();

    await applicantPage.getByRole("button", { name: "Apply Now" }).click();
    const note = "Synthetic note for the job poster";
    await applicantPage.getByPlaceholder("Add an optional note introducing yourself and your relevant projects...")
      .fill(note);
    await applicantPage.getByRole("button", { name: "Submit Application" }).click();
    await expect(applicantPage.getByText("Applied ✓", { exact: true }).last()).toBeVisible();
    await applicantPage.getByRole("button", { name: "Close", exact: true }).click();
    await applicantPage.reload();
    await applicantPage.getByRole("heading", { name: title, exact: true }).click();
    await expect(applicantPage.getByRole("button", { name: "Close", exact: true })).toBeVisible();
    await expect(applicantPage.getByRole("button", { name: "Apply Now" })).toHaveCount(0);
    await expect(applicantPage.getByTitle("Edit job")).toHaveCount(0);

    const notification = await admin.from("notifications").select("recipient_id, actor_id, type").eq("job_id", jobId);
    if (notification.error) throw notification.error;
    expect(notification.data).toEqual([{ recipient_id: owner.id, actor_id: visitor.id, type: "job_application" }]);
    await page.reload();
    await page.getByRole("button", { name: "Applicants (1)", exact: true }).click();
    await expect(page.getByText(note, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();

    const revision = `Edited ${title}`;
    await page.getByTitle("Edit job").click();
    await titleInput.fill(revision);
    await page.getByRole("button", { name: "Save Changes", exact: true }).click();
    await expect(page.getByRole("heading", { name: revision, exact: true })).toBeVisible();
    await page.getByTitle("Edit job").click();
    await page.getByTitle("Delete job listing").click();
    await page.getByRole("button", { name: "Confirm Delete" }).click();
    await expect(page.getByRole("heading", { name: revision, exact: true })).toHaveCount(0);
    const applications = await admin.from("job_applications").select("id").eq("job_id", jobId);
    if (applications.error) throw applications.error;
    expect(applications.data).toEqual([]);
  } finally {
    await visitorContext.close();
  }
});
