import { expect, test, type Page } from "@playwright/test";
import { displayAppointmentDate } from "../../src/appointment-date";

async function send(page: Page, message: string) {
  await page.getByRole("textbox", { name: "Message", exact: true }).fill(message);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toHaveValue("");
}

test("a mobile patient can book, verify, reschedule and cancel through chat", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Book an appointment" })).toBeEnabled();

  const openDate = new Date();
  openDate.setUTCDate(openDate.getUTCDate() + ((8 - openDate.getUTCDay()) % 7 || 7));
  const date = openDate.toISOString().slice(0, 10);
  await send(page, "Availability for Dr. Amara Vale on " + date);
  await expect(page.getByText("Dr. Amara Vale is available on " + displayAppointmentDate(date) + ".", { exact: true })).toBeVisible();
  const [first, second] = await page.getByRole("group", { name: /Times for Dr. Amara Vale/ }).getByRole("button").allTextContents();
  expect(first).toBeTruthy();
  expect(second).toBeTruthy();

  await send(page, "Book Dr. Amara Vale on " + date + " at " + first);
  await expect(page.getByText(/what synthetic patient name/i)).toBeVisible();
  await send(page, "River Sample");
  await send(page, "+12025550102");
  await expect(page.getByRole("button", { name: "Confirm booking" })).toBeVisible();
  await expect(page.getByText("Appointment booked", { exact: true })).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText("Appointment booked", { exact: true })).toBeVisible();
  const reference = (await page.locator(".reference code").last().innerText()).trim();
  expect(reference).toMatch(/^CURA-[0-9A-F]{24}$/);

  const stranger = await browser.newPage();
  try {
    await stranger.goto(page.url());
    await send(stranger, "Cancel " + reference + " +12025550102");
    await expect(stranger.getByText(/couldn’t verify that appointment/)).toBeVisible();
    await expect(stranger.getByRole("button", { name: "Confirm cancellation" })).toHaveCount(0);
  } finally {
    await stranger.close();
  }

  await send(page, "Look up " + reference + " +12025550102");
  await expect(page.getByText("Here is the verified appointment.")).toBeVisible();
  await send(page, "Reschedule " + reference + " +12025550102 on " + date + " at " + second);
  await page.getByRole("button", { name: "Confirm reschedule" }).click();
  await expect(page.getByText("Your appointment is rescheduled.")).toBeVisible();
  await send(page, "Cancel " + reference + " +12025550102");
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByText("Appointment cancelled", { exact: true })).toBeVisible();
});

test("operator authorization, handover and literal chat rendering", async ({ page, browser, request, baseURL }) => {
  const secret = process.env.PLAYWRIGHT_OPERATOR_SECRET ?? process.env.OPERATOR_SECRET;
  const denied = await request.get("/api/operator");
  expect([401, 404]).toContain(denied.status());
  const crossOrigin = await request.post("/api/session", {
    headers: { Origin: "https://unrelated.example" }, data: {},
  });
  expect(crossOrigin.status()).toBe(403);

  await page.goto("/");
  await send(page, "Talk to an operator <b>literal text</b>");
  await expect(page.getByText(/response will appear in this chat/)).toBeVisible();
  await expect(page.getByRole("log").locator("b")).toHaveCount(0);
  await expect(page.getByText(/<b>literal text<\/b>/)).toBeVisible();
  if (!secret) return;

  const operator = await browser.newPage();
  try {
    await operator.goto(new URL("/operator", baseURL).href);
    await operator.getByLabel("Operator access secret").fill(secret);
    await operator.getByRole("button", { name: "Open operator tools" }).click();
    await operator.getByRole("button", { name: /requested · open/ }).first().click();
    await expect(operator.getByText(/<b>literal text<\/b>/)).toBeVisible();
    await operator.getByLabel("Reply to test patient").fill("This is the staging operator reply.");
    await operator.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("This is the staging operator reply.")).toBeVisible({ timeout: 15_000 });
  } finally {
    await operator.close();
  }
});

test("chat rejects malformed bodies and limits repeated requests", async ({ request, baseURL }) => {
  const headers = { Origin: new URL(baseURL!).origin };
  const session = await request.post("/api/session", { headers, data: {} });
  expect(session.status()).toBe(201);
  const invalid = await request.post("/api/chat", { headers, data: { message: 42 } });
  expect(invalid.status()).toBe(400);
  // Allow for a fixed-window boundary during the sequence.
  for (let attempt = 0; attempt < 41; attempt += 1) {
    const response = await request.post("/api/chat", { headers, data: { message: 42 } });
    if (response.status() === 429) {
      expect(response.headers()["retry-after"]).toBe("60");
      return;
    }
    expect(response.status()).toBe(400);
  }
  throw new Error("Expected chat rate limiting");
});
