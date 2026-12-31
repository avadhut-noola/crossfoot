import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import readSheets from "./read-xlsx.ts";

test("pick a sample, fix it, confirm and export", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));

  await page.goto("/");
  await page.getByRole("link", { name: /Wrong grand total/ }).click();
  await expect(page.getByRole("heading", { name: "1 thing to look at" })).toBeVisible();

  await page.getByRole("button", { name: /^Grand total/ }).click();
  const total = page.getByRole("textbox", { name: "Grand total" });
  await expect(total).toBeFocused();
  await total.fill("19,647.00");
  await expect(page.getByRole("heading", { name: "Nothing flagged" })).toBeVisible();
  await expect(page.getByText("Read as: 20,547.00")).toBeVisible();

  const excel = page.getByRole("button", { name: "Export to Excel" });
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await expect(page.getByText("Ready to export.")).toBeVisible();

  const [workbook] = await Promise.all([page.waitForEvent("download"), excel.click()]);
  expect(workbook.suggestedFilename()).toBe("crossfoot-TC-26-27-0115.xlsx");
  const sheets = await readSheets(await workbook.path());
  expect(sheets).toContain("Grand total");
  expect(sheets).toContain("<v>19647</v>");

  const json = page.getByRole("button", { name: "JSON" });
  const [file] = await Promise.all([page.waitForEvent("download"), json.click()]);
  const saved = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(saved.invoice.grand_total).toBe(19647);
  expect(saved.review.changes).toHaveLength(1);

  // Editing a confirmed field takes its confirmation away.
  await total.fill("19,648.00");
  await expect(page.getByText("3 of 4 confirmed")).toBeVisible();
  expect(problems).toEqual([]);
});

test("exporting too early leads to each field still to confirm", async ({ page }) => {
  let downloads = 0;
  page.on("download", () => downloads++);
  await page.goto("/#/01_clean_intra");
  await page.getByRole("checkbox", { name: /Buyer GSTIN/ }).check();
  const excel = page.getByRole("button", { name: "Export to Excel" });
  let left = 3;
  for (const name of [/Supplier GSTIN/, /Invoice number/, /Grand total/]) {
    await excel.click();
    await expect(page.getByText(`Confirm ${left--} more to export`)).toBeVisible();
    const box = page.getByRole("checkbox", { name });
    await expect(box).toBeFocused();
    await expect(box).toHaveAccessibleDescription(/then tick it to export/);
    await page.keyboard.press("Space");
    await expect(box).toBeChecked();
  }
  expect(downloads).toBe(0);
  await Promise.all([page.waitForEvent("download"), excel.click()]);
});

test("a removed line and a full reset can both be undone", async ({ page }) => {
  await page.goto("/#/01_clean_intra");
  await page.getByRole("button", { name: "Remove line 2" }).click();
  await expect(page.getByText("Removed Hex bolt M8 (box).")).toBeVisible();
  const putBack = page.getByRole("button", { name: "Put it back" });
  await expect(putBack).toBeFocused();
  await putBack.click();
  const second = page.getByRole("textbox", { name: "Line 2, description" });
  await expect(second).toHaveValue("Hex bolt M8 (box)");
  await expect(second).toBeFocused();

  const name = page.getByRole("textbox", { name: "Supplier name" });
  await name.fill("New name");
  await page.getByRole("button", { name: "Undo all my changes" }).click();
  await expect(name).toHaveValue("Testwala Components (Fictional)");
  await page.getByRole("button", { name: "Put them back" }).click();
  await expect(name).toHaveValue("New name");
});

test("warns before unsaved corrections are lost, and not after an export", async ({ page }) => {
  let warnings = 0;
  page.on("dialog", (dialog) => {
    warnings++;
    return dialog.accept();
  });
  await page.goto("/#/01_clean_intra");
  const name = page.getByRole("textbox", { name: "Supplier name" });
  await name.click();
  await page.reload();
  expect(warnings).toBe(0);

  await name.fill("New name");
  await page.reload();
  expect(warnings).toBe(1);

  await name.fill("New name");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "JSON" }).click(),
  ]);
  await page.reload();
  expect(warnings).toBe(1);
});

test("a phone shows every line item value and a one-row export bar", async ({ page }) => {
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/#/01_clean_intra");
    for (const field of ["description", "HSN", "quantity", "rate", "GST %", "amount"]) {
      const box = await page.getByRole("textbox", { name: `Line 1, ${field}` }).boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      expect(box?.width).toBeGreaterThan(60);
    }
    const bar = await page.getByRole("region", { name: "Export" }).boundingBox();
    expect(bar?.height).toBeLessThan(80);
  }
});

test("fits a phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const path of ["/", "/#/09_blurry_photo"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra).toBe(0);
  }
});
