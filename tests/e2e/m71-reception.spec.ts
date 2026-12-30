import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Locator } from "@playwright/test";
import { addDays, clinicDay, displayAppointmentDate, isoDay } from "../../src/appointment-date";

const mobile = { width: 390, height: 844 };
const desktop = { width: 1440, height: 900 };
const today = clinicDay();
const weekday = isoDay(today).getUTCDay();
const monday = addDays(today, ((8 - weekday) % 7 || 7) + 14);
const tuesday = addDays(monday, 1);
const wednesday = addDays(monday, 2);

function input(page: Page) { return page.getByRole("textbox", { name: "Message", exact: true }); }
function transcript(page: Page) { return page.getByRole("log", { name: "Conversation" }); }
async function connect(page: Page) {
  await page.goto("/");
  await expect(input(page)).toBeEnabled();
}
async function send(page: Page, message: string) {
  await input(page).fill(message);
  await input(page).press("Enter");
  await expect(input(page)).toHaveValue("");
}
async function chooseDate(page: Page, scope: Locator, date: string) {
  await scope.getByRole("button", { name: /^(Choose a date|Change date)/ }).click();
  const calendar = page.getByRole("dialog", { name: "Appointment date" });
  await expect(calendar).toBeVisible();
  const dateButton = calendar.locator('[data-day="' + date + '"]:not([data-outside]) button');
  if (!await dateButton.count()) await calendar.getByRole("button", { name: /next month/i }).click();
  await dateButton.click();
  await expect(calendar).toBeHidden();
}
async function chooseAvailable(scope: Locator) {
  await scope.getByRole("button", { name: "Check availability" }).click();
  const time = scope.locator(".time-slot").first();
  await expect(time).toBeVisible();
  const selected = await time.innerText();
  await time.click();
  await expect(time).toHaveAttribute("aria-pressed", "true");
  return selected;
}

test("one mobile visit draft survives sheet dismissal and both directions of resize (1–3)", async ({ page }) => {
  await page.setViewportSize(mobile);
  await connect(page);
  const trigger = page.getByRole("button", { name: "Find a visit" });
  const sheet = page.getByRole("dialog", { name: "Find a visit" });
  await trigger.click();
  const doctor = sheet.getByRole("radio", { name: "Dr. Niko Sen" });
  await expect(doctor).not.toBeChecked();

  await test.step("1. Doctor selection persists and focus returns on dismissal", async () => {
    await doctor.click();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await expect(doctor).toBeChecked();
  });

  let time = "";
  await test.step("2. Date, selected slot and continuation persist on a short sheet", async () => {
    await chooseDate(page, sheet, tuesday);
    time = await chooseAvailable(sheet);
    await sheet.getByRole("button", { name: "Close panel" }).click();
    await page.setViewportSize({ width: 320, height: 568 });
    await trigger.click();
    await expect(sheet.getByRole("button", { name: "Change date, " + displayAppointmentDate(tuesday) })).toBeVisible();
    await expect(sheet.getByRole("button", { name: time, exact: true })).toHaveAttribute("aria-pressed", "true");
    const continueButton = sheet.getByRole("button", { name: "Continue in chat" });
    await continueButton.scrollIntoViewIfNeeded();
    await expect(continueButton).toBeEnabled();
    await expect(continueButton).toBeInViewport();
  });

  await test.step("3. Mobile and desktop display the same choices after each breakpoint change", async () => {
    await page.setViewportSize(desktop);
    const rail = page.getByRole("region", { name: "Find a visit" });
    await expect(sheet).toBeHidden();
    await expect(rail.getByRole("radio", { name: "Dr. Niko Sen" })).toBeChecked();
    await expect(rail.getByRole("button", { name: time, exact: true })).toHaveAttribute("aria-pressed", "true");
    const next = rail.locator(".time-slot").nth(1);
    const nextTime = await next.innerText();
    await next.click();
    await page.setViewportSize(mobile);
    await trigger.click();
    await expect(sheet.getByRole("button", { name: nextTime, exact: true })).toHaveAttribute("aria-pressed", "true");
    await sheet.getByRole("button", { name: "Reset selections" }).click();
    await expect(sheet.getByRole("radio", { name: "Dr. Niko Sen" })).not.toBeChecked();
    await expect(sheet.getByRole("button", { name: "Check availability" })).toBeDisabled();
  });
});

test("doctor and date edits invalidate a selected time and obsolete slots (4–5)", async ({ page }) => {
  await page.setViewportSize(desktop);
  await connect(page);
  const rail = page.getByRole("region", { name: "Find a visit" });
  const amara = rail.getByRole("radio", { name: "Dr. Amara Vale" });
  await amara.click();
  await chooseDate(page, rail, monday);
  await chooseAvailable(rail);
  await test.step("4. Editing the doctor removes the previous doctor's slots", async () => {
    await rail.getByRole("radio", { name: "Dr. Leena Moss" }).click();
    await expect(rail.locator(".time-slot")).toHaveCount(0);
    await expect(rail.getByRole("button", { name: "Continue in chat" })).toHaveCount(0);
    await expect(rail.getByRole("button", { name: /Change date/ })).toHaveAccessibleName("Change date, " + displayAppointmentDate(monday));
  });
  await chooseAvailable(rail);
  await test.step("5. Editing the date invalidates the previously selected time", async () => {
    await chooseDate(page, rail, tuesday);
    await expect(rail.locator(".time-slot")).toHaveCount(0);
    await expect(rail.getByRole("button", { name: "Check availability" })).toBeEnabled();
    await chooseAvailable(rail);
    await expect(rail.getByRole("button", { name: "Change date, " + displayAppointmentDate(tuesday) })).toBeVisible();
  });
});

test("a matching response for a previously selected doctor does not replace the new draft (6)", async ({ page }) => {
  await page.setViewportSize(desktop);
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => { finish = resolve; });
  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await gate;
    await route.fulfill({ json: { messages: [{
      id: 5601, role: "assistant", body: "Dr. Amara Vale is available on " + displayAppointmentDate(monday) + ".",
      createdAt: new Date().toISOString(), metadata: { availability: { doctorId: "amara-vale", date: monday, slots: ["09:00"] } },
    }] } });
  });
  await connect(page);
  const rail = page.getByRole("region", { name: "Find a visit" });
  await rail.getByRole("radio", { name: "Dr. Amara Vale" }).click();
  await chooseDate(page, rail, monday);
  await rail.getByRole("button", { name: "Check availability" }).click();
  await expect(rail.getByRole("button", { name: "Checking…" })).toBeDisabled();
  await rail.getByRole("radio", { name: "Dr. Niko Sen" }).click();
  finish();
  await expect(transcript(page).getByText(/Dr. Amara Vale is available/)).toBeInViewport();
  await expect(rail.getByRole("radio", { name: "Dr. Niko Sen" })).toBeChecked();
  await expect(rail.locator(".time-slot")).toHaveCount(0);
  await expect(rail.getByRole("button", { name: "Check availability" })).toBeEnabled();
});

test("clinic days are readable in the transcript while responses retain ISO dates (7)", async ({ page }) => {
  await page.setViewportSize(desktop);
  await connect(page);
  const rail = page.getByRole("region", { name: "Find a visit" });
  await rail.getByRole("radio", { name: "Dr. Amara Vale" }).click();
  await chooseDate(page, rail, wednesday);
  const reply = page.waitForResponse((response) => response.url().endsWith("/api/chat") && response.request().method() === "POST");
  await rail.getByRole("button", { name: "Check availability" }).click();
  const messages = (await (await reply).json()).messages;
  const formatted = displayAppointmentDate(wednesday);
  expect(messages.at(-1).metadata.availability.date).toBe(wednesday);
  await expect(transcript(page).getByText("Show me Dr. Amara Vale’s available times for " + formatted + ".", { exact: true })).toBeVisible();
  await expect(transcript(page).getByText("Dr. Amara Vale is available on " + formatted + ".", { exact: true })).toBeVisible();
  await expect(transcript(page).getByText(wednesday, { exact: false })).toHaveCount(0);
  await expect(transcript(page).getByRole("group", { name: /Times for Dr. Amara Vale/ }).getByRole("button").first()).toBeVisible();
});

test("outside booking window, invalid dates and repeated input lead to useful recovery (8–10)", async ({ page }) => {
  await connect(page);
  await send(page, "Book Dr. Niko Sen");
  await test.step("8. Booking-window reply offers a real latest-date search", async () => {
    await send(page, "I want after 90 days");
    await expect(transcript(page).getByText(/up to 90 days ahead/)).toBeVisible();
    await transcript(page).getByRole("button", { name: "Check latest date" }).click();
    await expect(transcript(page).getByText(/latest matching date/)).toBeVisible();
    await expect(transcript(page).getByRole("button", { name: /Confirm booking/ })).toHaveCount(0);
  });
  await test.step("9. Numeric ambiguity, a past date and Sunday each receive specific guidance", async () => {
    await send(page, "3/4");
    await expect(transcript(page).getByText(/write the month in full/i)).toBeVisible();
    await send(page, "yesterday");
    await expect(transcript(page).getByText(/already passed/)).toBeVisible();
    await send(page, addDays(monday, -1));
    await expect(transcript(page).getByText(/closed on Sundays/)).toBeVisible();
    await send(page, "2027-02-30");
    await expect(transcript(page).getByText(/doesn’t exist on the calendar/)).toBeVisible();
  });
  await test.step("10. Repeated misunderstandings offer human help and a fresh start", async () => {
    await expect(transcript(page).getByText(/I may have misunderstood/).last()).toBeVisible();
    await expect(transcript(page).getByRole("button", { name: "Speak to reception" })).toBeVisible();
    await send(page, "Start over");
    await expect(transcript(page).getByText(/current request is cleared/)).toBeVisible();
    await expect(transcript(page).getByRole("button", { name: /Confirm booking/ })).toHaveCount(0);
  });
});

test("only explicit controls commit booking changes and the handover still works (11, 16)", async ({ page, browser, baseURL }) => {
  await page.setViewportSize(mobile);
  await connect(page);
  await send(page, "Availability for Dr. Amara Vale on " + monday);
  const offered = transcript(page).getByRole("group", { name: /Times for Dr. Amara Vale/ }).getByRole("button");
  await expect(offered.nth(1)).toBeVisible();
  const [first, second] = await offered.allTextContents();
  await send(page, "Book Dr. Amara Vale on " + monday + " at " + first);
  await send(page, "Avery Demo");
  await send(page, "My phone is +1202555010");
  await expect(transcript(page).getByText(/reserved test phone number/).last()).toBeVisible();
  await send(page, "+12025550101");
  await test.step("11. Approval typed into chat keeps the appointment pending", async () => {
    await expect(page.getByRole("button", { name: "Confirm booking" })).toBeVisible();
    await send(page, "Go ahead");
    await expect(transcript(page).getByText(/use the confirmation button/i)).toBeVisible();
    await expect(transcript(page).getByText("Appointment booked", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await expect(transcript(page).getByText("Appointment booked", { exact: true })).toBeVisible();
  });
  await test.step("16. Verified chat actions can reschedule, cancel and request an operator", async () => {
    await page.getByRole("button", { name: "Reschedule visit" }).click();
    await expect(transcript(page).locator(".bubble-content").last()).toContainText("What reserved test phone number");
    await send(page, "+12025550101");
    await send(page, monday + " at " + second);
    await page.getByRole("button", { name: "Confirm reschedule" }).click();
    await expect(transcript(page).getByText("Your appointment is rescheduled.")).toBeVisible();
    await page.getByRole("button", { name: "Cancel visit" }).click();
    await expect(transcript(page).locator(".bubble-content").last()).toContainText("What reserved test phone number");
    await send(page, "+12025550101");
    await page.getByRole("button", { name: "Confirm cancellation" }).click();
    await expect(transcript(page).getByText("Appointment cancelled", { exact: true })).toBeVisible();
    await send(page, "Speak to someone");
    await expect(transcript(page).getByText("Operator requested", { exact: true })).toBeVisible();
    const secret = process.env.PLAYWRIGHT_OPERATOR_SECRET ?? process.env.OPERATOR_SECRET;
    expect(Boolean(secret), "A temporary local operator secret is required for M7.1").toBe(true);
    const operatorContext = await browser.newContext();
    const operator = await operatorContext.newPage();
    try {
      await operator.goto(new URL("/operator", baseURL).href);
      await operator.getByLabel("Operator access secret").fill(secret!);
      await operator.getByRole("button", { name: "Open operator tools" }).click();
      await operator.getByRole("button", { name: /requested · open/ }).first().click();
      await operator.getByLabel("Reply to test patient").fill("The Paperfern test desk received your message.");
      await operator.getByRole("button", { name: "Send reply" }).click();
      await expect(transcript(page).getByText("The Paperfern test desk received your message.")).toBeVisible({ timeout: 15_000 });
      await operator.getByText("Audit log", { exact: true }).click();
      await expect(operator.getByText("Appointment cancellation", { exact: true }).first()).toBeVisible();
      const scan = await new AxeBuilder({ page: operator }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(scan.violations).toEqual([]);
    } finally {
      await operatorContext.close();
    }
  });
});
