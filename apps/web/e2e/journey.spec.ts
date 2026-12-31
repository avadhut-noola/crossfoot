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
  await expect(page.getByText("Patram read: 20,547.00")).toBeVisible();

  const excel = page.getByRole("button", { name: "Export to Excel" });
  await expect(excel).toBeDisabled();
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await expect(excel).toBeEnabled();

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
  await expect(excel).toBeDisabled();
  expect(problems).toEqual([]);
});

test("the next button steps through the fields still to confirm", async ({ page }) => {
  await page.goto("/#/01_clean_intra");
  await page.getByRole("checkbox", { name: /Buyer GSTIN/ }).check();
  const next = page.getByRole("button", { name: "Next to confirm" });
  for (const name of ["Supplier GSTIN", "Invoice number", "Grand total", "Supplier GSTIN"]) {
    await next.click();
    await expect(page.getByRole("textbox", { name })).toBeFocused();
  }
});

test("the upload button explains that uploads are not open", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Upload an invoice" }).click();
  await expect(page.getByRole("dialog")).toContainText("Uploads are not open yet");
  await page.getByRole("button", { name: "Back to the samples" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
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
