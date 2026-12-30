import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect, test, type Page } from "@playwright/test";

const sizes = [
  [320, 568], [360, 800], [390, 844], [412, 915], [430, 932], [768, 1024],
  [1366, 768], [1440, 900], [1920, 1080], [844, 390],
] as const;

async function open(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeEnabled();
}

test("editor, transcript and document fit the requested responsive geometries (12–13)", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const longName = "Dr. Leena Moss".repeat(8);
  await page.route("**/api/session", (route) => route.fulfill({ json: { messages: Array.from({ length: 55 }, (_, index) => ({
    id: index + 1, role: index % 2 || index === 54 ? "assistant" : "patient",
    body: index % 4 === 0 ? "Synthetic message " + "long-test-word".repeat(31) : "Test conversation message " + (index + 1),
    createdAt: "2026-12-29T07:00:00.000Z",
    metadata: index === 54 ? { booking: {
      doctor: longName, date: "2027-01-18", time: "14:30", status: "cancelled",
      reference: "CURA-0123456789ABCDEF01234567",
    } } : null,
  })) } }));
  await open(page);
  const editor = page.getByRole("textbox", { name: "Message", exact: true });
  const transcript = page.getByRole("region", { name: "Reception transcript" });
  await editor.fill(("A synthetic multiline draft.\n").repeat(14));
  for (const [width, height] of sizes) {
    await test.step(width + " × " + height, async () => {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
      }))).toEqual({ viewport: width, content: width });
      const geometry = await page.evaluate(() => {
        const composer = document.querySelector(".prompt-form")!.getBoundingClientRect();
        const scroller = document.querySelector(".chat-viewport")!;
        return { bottom: composer.bottom, documentHeight: document.documentElement.scrollHeight, scrolls: scroller.scrollHeight > scroller.clientHeight };
      });
      expect(geometry.scrolls).toBe(true);
      const doctor = page.getByText(longName, { exact: true });
      expect(await doctor.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(await doctor.evaluate((node) => node.clientWidth) + 1);
      if (width <= 820) {
        expect(geometry.documentHeight).toBeLessThanOrEqual(height + 1);
        expect(geometry.bottom).toBeLessThanOrEqual(height);
      }
      const send = page.getByRole("button", { name: "Send", exact: true });
      if (height < 413) await send.scrollIntoViewIfNeeded();
      await expect(send).toBeInViewport();
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await editor.focus();
  await page.setViewportSize({ width: 390, height: 452 });
  await expect(editor).toBeFocused();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  await transcript.press("Home");
  await expect.poll(() => transcript.evaluate((node) => node.scrollTop)).toBeLessThan(5);

});

test("actual Chromium tab zoom to 200% reflows the reception (13)", async ({ baseURL }, info) => {
  const extension = info.outputPath("tab-zoom-extension");
  await mkdir(extension, { recursive: true });
  await writeFile(join(extension, "manifest.json"), JSON.stringify({
    manifest_version: 3, name: "CURA test zoom", version: "1.0.0",
    permissions: ["tabs"], background: { service_worker: "worker.js" },
  }));
  await writeFile(join(extension, "worker.js"), "chrome.runtime.onInstalled.addListener(() => {});");
  const zoom = await chromium.launchPersistentContext(info.outputPath("zoom-profile"), {
    channel: "chromium", viewport: null,
    args: ["--window-size=1440,900", "--disable-extensions-except=" + extension, "--load-extension=" + extension],
  });
  try {
    const zoomPage = zoom.pages()[0];
    await zoomPage.goto(baseURL!);
    await expect(zoomPage.getByRole("textbox", { name: "Message", exact: true })).toBeEnabled();
    const unzoomed = await zoomPage.evaluate(() => innerWidth);
    const worker = zoom.serviceWorkers()[0] ?? await zoom.waitForEvent("serviceworker");
    const factor = await worker.evaluate(async () => {
      const chrome = (globalThis as unknown as { chrome: { tabs: {
        query: (options: { active: boolean }) => Promise<{ id: number }[]>;
        setZoom: (id: number, scale: number) => Promise<void>;
        getZoom: (id: number) => Promise<number>;
      } } }).chrome;
      const [{ id }] = await chrome.tabs.query({ active: true });
      await chrome.tabs.setZoom(id, 2);
      return chrome.tabs.getZoom(id);
    });
    expect(factor).toBe(2);
    await expect.poll(() => zoomPage.evaluate(() => innerWidth)).toBeLessThanOrEqual(Math.ceil(unzoomed / 2) + 2);
    const send = zoomPage.getByRole("button", { name: "Send", exact: true });
    await send.scrollIntoViewIfNeeded();
    await expect(send).toBeInViewport();
    const bounds = await zoomPage.evaluate(() => ({
      content: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth,
    }));
    expect(bounds.content).toBeLessThanOrEqual(bounds.viewport);
  } finally {
    await zoom.close();
  }
});

test("reduced motion disables message, sheet and send movement and preserves keyboard access (14)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const trigger = page.getByRole("button", { name: "Find a visit" });
  await trigger.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Find a visit" });
  await expect(sheet.getByRole("radiogroup")).toBeVisible();
  expect(await sheet.evaluate((node) => parseFloat(getComputedStyle(node).animationDuration))).toBeLessThanOrEqual(0.001);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  await field.fill("Clinic hours");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText(/open Monday to Saturday/)).toBeInViewport();
  await expect(page.locator(".ripple-wave")).toHaveCount(0);
  const animation = await page.locator('[data-arrival="true"] .message-row').last().evaluate((node) => getComputedStyle(node).animationName);
  expect(animation).toBe("none");
  await page.reload();
  await expect(page.getByText(/open Monday to Saturday/)).toBeInViewport();
  await expect(page.locator('[data-arrival="true"]')).toHaveCount(0);
});

test("failed send stays editable and offers a usable retry on mobile (15)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const field = page.getByRole("textbox", { name: "Message", exact: true });
  let attempts = 0;
  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempts++;
    if (attempts === 1) return route.abort("failed");
    return route.continue();
  });
  await field.fill("Clinic hours");
  await field.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Check your connection" })).toBeInViewport();
  await expect(field).toHaveValue("Clinic hours");
  await expect(field).toBeFocused();
  const retry = page.getByRole("button", { name: "Try again", exact: true });
  await expect(retry).toBeInViewport();
  await retry.click();
  expect(attempts).toBe(2);
  await expect(field).toHaveValue("");
  await expect(page.getByText(/open Monday to Saturday/)).toBeInViewport();
});
