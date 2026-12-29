import { expect, test } from "@playwright/test";

test("the patient interface identifies the fictional staging environment", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Paperfern Clinic" })).toBeVisible();
  await expect(page.getByText(/never submit real patient information/i)).toBeVisible();
});
