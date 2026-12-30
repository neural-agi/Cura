import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { clinic } from "../../src/clinic";

const isoDate = new Intl.DateTimeFormat("en-CA", { timeZone: clinic.timezone, year: "numeric", month: "2-digit", day: "2-digit" });

async function message(page: Page, text: string) {
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await input.fill(text);
  await input.press("Enter");
  await expect(input).toHaveValue("");
}

test("scheduler uses returned slots and requires confirmation before issuing a copyable reference", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  const schedule = page.getByRole("region", { name: "Find a visit" });
  const doctor = schedule.getByRole("radio", { name: "Dr. Amara Vale" });
  await doctor.focus();
  await doctor.press("Space");
  await expect(doctor).toBeChecked();
  await doctor.press("ArrowDown");
  await expect(schedule.getByRole("radio", { name: "Dr. Niko Sen" })).toBeChecked();
  await page.keyboard.press("ArrowUp");
  await expect(doctor).toBeChecked();

  const dateTrigger = schedule.getByRole("button", { name: "Choose a date" });
  await dateTrigger.press("Enter");
  const picker = page.getByRole("dialog", { name: "Appointment date" });
  await expect(picker).toBeVisible();
  await expect(picker.locator("button:focus")).toHaveCount(1);
  await expect(picker.getByRole("grid")).toBeVisible();

  const weekday = new Intl.DateTimeFormat("en", { timeZone: clinic.timezone, weekday: "short" }).format(new Date());
  const daysUntilMonday = ({ Sun: 1, Mon: 7, Tue: 6, Wed: 5, Thu: 4, Fri: 3, Sat: 2 })[weekday]!;
  const date = isoDate.format(new Date(Date.now() + daysUntilMonday * 86_400_000));
  const focusedDay = picker.locator("button:focus");
  const focusedDate = () => focusedDay.evaluate((button) => button.closest("[data-day]")?.getAttribute("data-day"));
  for (let step = 0; step < 8 && await focusedDate() !== date; step++) await page.keyboard.press("ArrowRight");
  expect(await focusedDate()).toBe(date);
  await page.keyboard.press("Enter");
  await expect(picker).toBeHidden();
  await expect(schedule.getByRole("button", { name: /Change date/ })).toBeFocused();
  await expect(schedule.getByRole("button", { name: "Continue in chat" })).toHaveCount(0);

  const availabilityResponse = page.waitForResponse((response) => response.url().endsWith("/api/chat") && response.request().method() === "POST");
  await schedule.getByRole("button", { name: "Check availability" }).click();
  const availability = (await (await availabilityResponse).json()).messages.at(-1).metadata.availability as {
    doctorId: string; date: string; slots: string[];
  };
  expect(availability).toMatchObject({ date, doctorId: "amara-vale" });
  expect(availability.slots.length).toBeGreaterThan(0);
  await schedule.getByRole("button", { name: "Morning", exact: true }).click();
  await expect(schedule.locator(".time-slot")).toHaveText(availability.slots.filter((slot) => slot < "12:00"));
  await schedule.getByRole("button", { name: "Afternoon", exact: true }).click();
  const afternoon = availability.slots.filter((slot) => slot >= "12:00");
  if (afternoon.length) await expect(schedule.locator(".time-slot")).toHaveText(afternoon);
  else await expect(schedule.getByText("No slots in this time period.")).toBeVisible();
  const time = availability.slots[0];
  await schedule.getByRole("button", { name: time < "12:00" ? "Morning" : "Afternoon" }).click();
  await schedule.getByRole("button", { name: time, exact: true }).click();
  const desktopScan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(desktopScan.violations).toEqual([]);
  await schedule.getByRole("button", { name: "Continue in chat" }).click();

  await expect(page.getByText(/what synthetic patient name/i)).toBeVisible();
  await message(page, "Morgan Test");
  await message(page, "+12025550103");
  await expect(page.getByRole("button", { name: "Confirm booking" })).toBeVisible();
  await expect(page.getByText("Appointment booked", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText("Appointment booked", { exact: true })).toBeVisible();
  const reference = await page.locator(".reference code").innerText();
  await page.getByRole("button", { name: "Copy confirmation reference" }).click();
  await expect(page.getByText("Confirmation reference copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(reference);
  await message(page, "Cancel " + reference + " +12025550103");
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByText("Appointment cancelled", { exact: true })).toBeVisible();
});

test("availability for a different date cannot become an actionable slot", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const { message } = route.request().postDataJSON() as { message: string };
    expect(message).toMatch(/^Show me Dr\. Amara Vale’s available times for \w+, \d{1,2} \w+(?: \d{4})?\.$/);
    await route.fulfill({ json: {
      messages: [{
        id: 1, role: "assistant", body: "Available at 09:00", createdAt: "2026-12-29T08:30:00.000Z",
        metadata: { availability: { doctorId: "amara-vale", date: "2020-01-01", slots: ["09:00"] } },
      }],
    } });
  });
  await page.goto("/");
  const schedule = page.getByRole("region", { name: "Find a visit" });
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeEnabled();
  await schedule.getByRole("radio", { name: "Dr. Amara Vale" }).click();
  await schedule.getByRole("button", { name: "Choose a date" }).press("Enter");
  const picker = page.getByRole("dialog", { name: "Appointment date" });
  await expect(picker.locator("button:focus")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await schedule.getByRole("button", { name: "Check availability" }).click();
  await expect(schedule.getByRole("alert")).toHaveText("Availability couldn’t be loaded. Try again.");
  await expect(schedule.getByRole("button", { name: "09:00", exact: true })).toHaveCount(0);
  await expect(schedule.getByRole("button", { name: "Continue in chat" })).toHaveCount(0);
});

test("mobile sheets trap and restore keyboard focus and pass a WCAG A/AA scan in reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeEnabled();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);
  const details = page.getByRole("button", { name: "Clinic details", exact: true });
  await details.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Clinic details" });
  await expect(sheet.getByText("Sample patient")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Close panel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(sheet.getByRole("button", { name: "Close panel" })).toBeFocused();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(details).toBeFocused();

  const find = page.getByRole("button", { name: "Find a visit" });
  await find.press("Enter");
  const schedule = page.getByRole("dialog", { name: "Find a visit" });
  await expect(schedule.getByRole("radiogroup")).toBeVisible();
  await expect(schedule.getByRole("button", { name: "Check availability" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(find).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("duplicate sends collapse into one pending request and connection failure preserves the draft", async ({ page }) => {
  let posts = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const chat = "**/api/chat";
  await page.route(chat, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts++;
    await gate;
    await route.fulfill({ status: 502, contentType: "text/plain", body: "Unavailable" });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await input.fill("Clinic hours");
  await input.press("Shift+Enter");
  await expect(input).toHaveValue("Clinic hours\n");
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  expect(posts).toBe(0);
  await input.evaluate((field: HTMLTextAreaElement) => { field.form?.requestSubmit(); field.form?.requestSubmit(); });
  const pending = page.getByRole("status").filter({ hasText: "Reception is responding" });
  await expect(pending).toBeVisible();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
  await expect(pending.locator(".text-shimmer")).toHaveCount(0);
  expect(posts).toBe(1);
  release();
  await expect(page.getByRole("alert").filter({ hasText: "Reception is unavailable" })).toBeVisible();
  await expect(input).toHaveValue("Clinic hours\n");
  await expect(input).toBeFocused();
  await page.unroute(chat);
  await input.press("Enter");
  await expect(page.getByRole("log").getByText(/open Monday to Saturday/)).toBeInViewport();
  await expect(pending).toHaveCount(0);
});

test("new operator messages preserve the reading position until Latest messages is activated", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const entries = Array.from({ length: 28 }, (_, index) => ({
    id: index + 1,
    role: index % 2 ? "assistant" : "patient",
    body: "Synthetic conversation turn " + (index + 1),
    createdAt: "2026-12-29T08:30:00.000Z",
    metadata: null,
  }));
  await page.route("**/api/session", (route) => route.fulfill({ json: { messages: entries } }));
  let releaseReply = false;
  await page.route("**/api/chat", (route) => route.fulfill({ json: { messages: releaseReply ? [
    ...entries,
    { id: 29, role: "operator", body: "Test operator reply", createdAt: "2026-12-29T08:45:00.000Z", metadata: null },
  ] : entries } }));
  await page.goto("/");
  const viewport = page.getByRole("region", { name: "Reception transcript" });
  const scrollPosition = () => viewport.evaluate((element) => element.scrollTop);
  const jump = page.getByRole("button", { name: "Latest messages" });
  await expect.poll(scrollPosition).toBeGreaterThan(300);
  await viewport.press("Home");
  await expect.poll(scrollPosition).toBeLessThan(5);
  await expect(jump).toBeVisible();
  releaseReply = true;
  await expect(page.getByRole("log").getByText("Test operator reply", { exact: true })).toHaveCount(1, { timeout: 15_000 });
  await expect.poll(scrollPosition).toBeLessThan(5);
  await jump.press("Enter");
  await expect.poll(scrollPosition).toBeGreaterThan(300);
  await expect(page.getByText("Operator replied", { exact: true })).toBeInViewport();
});
