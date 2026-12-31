import { expect, type Page, test } from "@playwright/test";

const total = (page: Page) => page.getByRole("textbox", { name: "Grand total" });
const sums = (page: Page) => page.getByRole("list", { name: "How the totals add up" });

test("the sums change with every correction", async ({ page }) => {
  await page.goto("/#/05_wrong_total");
  const last = sums(page).getByRole("listitem").last();
  await expect(last).toContainText("₹16,650.00 + CGST ₹1,498.50 + SGST ₹1,498.50 = ₹19,647.00");
  await expect(last).toContainText("₹20,547.00 is ₹900.00 too much");
  await total(page).fill("19600");
  await expect(last).toContainText("₹47.00 too little");
  await total(page).fill("19647");
  await expect(last).toContainText("Matches");
  await total(page).fill("");
  await expect(last).toContainText("A value is missing");
});

test("a finding shows its place on the invoice", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#/05_wrong_total");
  const marker = page.locator(".sheet .marker");
  await expect(marker).toHaveCount(0);
  await page.getByRole("button", { name: /Grand total/ }).press("Enter");
  await expect(total(page)).toBeFocused();
  await expect(marker).toBeInViewport({ ratio: 0.9 });
  // The grand total is printed below the middle of the text, on the right.
  const [mark, paper] = await Promise.all([
    marker.boundingBox(),
    page.locator(".sheet").boundingBox(),
  ]);
  if (!mark || !paper) throw new Error("nothing drawn");
  expect((mark.y + mark.height / 2 - paper.y) / paper.height).toBeCloseTo(891 / 1754, 1);

  // A removed line moves the others up on screen, but not on the paper.
  const amount = page.getByRole("textbox", { name: "Line 2, amount" });
  await amount.focus();
  const before = await marker.getAttribute("y");
  await page.getByRole("button", { name: "Remove line 1" }).click();
  await page.getByRole("textbox", { name: "Line 1, amount" }).focus();
  await expect(marker).toHaveAttribute("y", before ?? "");
  // Round-off is not printed, so nothing is pointed at.
  await page.getByRole("textbox", { name: "Round-off" }).focus();
  await expect(marker).toHaveCount(0);
});

test("on a phone, the printed value follows the field and never covers it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto("/#/08_scan_skewed");
  const closeUp = page.locator(".close-up");
  for (const name of ["Supplier name", "Invoice number", "Line 3, rate", "Grand total"]) {
    const field = page.getByRole("textbox", { name });
    await field.evaluate((element) => {
      element.scrollIntoView({ block: "start" });
      (element as HTMLElement).focus({ preventScroll: true });
    });
    await expect(closeUp).toBeVisible();
    await expect
      .poll(async () => {
        const [strip, input] = await Promise.all([closeUp.boundingBox(), field.boundingBox()]);
        return (input?.y ?? 0) - (strip?.height ?? 999);
      })
      .toBeGreaterThan(0);
  }
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBe(375);
});

test("an export ends with what was done and where to go next", async ({ page }) => {
  await page.goto("/#/05_wrong_total");
  await total(page).fill("19647");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export to Excel" }).click(),
  ]);
  await expect(page.getByRole("heading", { name: "Invoice exported" })).toBeFocused();
  await expect(page.getByText(/crossfoot-TC-26-27-0115\.xlsx.*1 correction\./)).toBeVisible();
  await expect(page.getByText("1 of 10 samples finished")).toBeVisible();
  await page.getByRole("link", { name: "Next: Wrong type of tax" }).click();
  await expect(page.getByRole("heading", { name: "Wrong type of tax" })).toBeVisible();
  await page.goBack();

  // Coming back starts afresh, so export again.
  await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "JSON" }).click(),
  ]);
  await expect(page.getByText(/crossfoot-TC-26-27-0115\.json/)).toBeVisible();
  // Once a value changes, the saved file is out of date.
  await total(page).fill("1");
  await expect(page.getByRole("heading", { name: "Invoice exported" })).toHaveCount(0);

  await page.getByRole("link", { name: "Crossfoot" }).click();
  await expect(page.getByText("1 of 10 samples finished")).toBeVisible();
  await expect(page.getByRole("link", { name: /Wrong grand total/ })).toContainText("Finished");
  await expect(page.getByRole("link", { name: /Mistyped GSTIN/ })).not.toContainText("Finished");
});

test("a round of spot the mistake works by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await page.getByRole("link", { name: "Spot the mistake" }).press("Enter");
  const status = page.getByRole("status");

  for (let i = 1; i <= 5; i++) {
    await expect(page.getByText(`Invoice ${i} of 5.`)).toBeVisible();
    if (i === 1) {
      // The buyer's GSTIN is never the mistake.
      await page.getByRole("button", { name: /^Buyer GSTIN/ }).press("Enter");
      await expect(status).toContainText("Buyer GSTIN is fine. Look again.");
    }
    if (i < 5) {
      await page.getByRole("button", { name: "Show me" }).press("Enter");
      await expect(status).toContainText("Here it is.");
    } else {
      const values = page.locator(".printed");
      for (let n = 0; n < (await values.count()); n++) {
        await values.nth(n).press("Enter");
        if (await page.getByText("You found it.").isVisible()) break;
      }
      await expect(status).toContainText("You found it.");
    }
    await expect(page.locator(".printed.answer").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.getByRole("button", { name: /Next invoice|See how you did/ }).press("Enter");
  }
  await expect(page.getByText(/You found 0 of 5 on the first try/)).toBeVisible();
  await page.getByRole("button", { name: "Play another round" }).click();
  await expect(page.getByText("Invoice 1 of 5.")).toBeVisible();
});
