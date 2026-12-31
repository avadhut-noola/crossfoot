import { expect, type Page, test } from "@playwright/test";

const image = (name: string) => `../../eval/images/${name}.png`;
const chooseFile = (page: Page) => page.getByLabel("Choose a PDF or a photo");
const read = (page: Page) => page.getByRole("button", { name: "Read this invoice" });
const accept = (page: Page) =>
  page.getByRole("checkbox", { name: "This is a fictional or test invoice" });

/** Answers in place of the API, for tests that must not share its upload limits. */
async function fakeApi(page: Page, status: object, start: { code: number; body: object }) {
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("**/status", (route) => route.fulfill({ json: status, headers }));
  await page.route("**/extract", (route) =>
    route.fulfill({ status: start.code, json: start.body, headers }),
  );
}
const OPEN = { open: true, left: 2, reason: null, retry_at: null };
const UNUSED = { code: 500, body: {} };

// Uses the real local API with saved results. This is the only test that spends its tries.
test("upload a photo and a PDF, review them, then reach the limit", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Upload an invoice" }).click();
  await expect(page.getByText("2 of 2 tries left.")).toBeVisible();

  await chooseFile(page).setInputFiles(image("05_wrong_total"));
  await expect(page.getByAltText("The page that will be read")).toBeVisible();
  await expect(read(page)).toBeDisabled();
  await accept(page).check();
  await read(page).click();
  await expect(page.getByRole("heading", { name: "Reading your invoice" })).toBeVisible();

  // The read carries on while the visitor looks at a sample.
  await page.getByRole("link", { name: "Try a sample invoice" }).click();
  await page.getByRole("link", { name: "Your invoice is ready" }).click();
  await expect(page.getByRole("heading", { name: "1 thing to look at" })).toBeVisible();
  await page.getByRole("textbox", { name: "Grand total" }).fill("19,647.00");
  await expect(page.getByRole("heading", { name: "Nothing flagged" })).toBeVisible();

  const printer = await browser.newPage();
  await printer.setContent("<h1>TAX INVOICE</h1>".repeat(12));
  const buffer = await printer.pdf({ format: "A4" });
  await printer.close();

  await page.goto("/#/upload");
  await page.getByRole("button", { name: "Upload another" }).click();
  await expect(page.getByText("1 of 2 tries left.")).toBeVisible();
  await chooseFile(page).setInputFiles({
    name: "invoice.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await expect(page.getByAltText("The page that will be read")).toBeVisible();
  await accept(page).check();
  await read(page).click();
  await expect(page.getByRole("heading", { name: "Your invoice is ready" })).toBeVisible();

  await page.getByRole("button", { name: "Upload another" }).click();
  await expect(page.getByRole("heading", { name: "Upload limit reached" })).toBeVisible();
  await expect(page.getByText(/You have used your 2 uploads\. Come back after/)).toBeVisible();

  // The second upload was never exported and cannot be read again today.
  const warning = page.waitForEvent("dialog");
  const reload = page.reload();
  await (await warning).accept();
  await reload;
});

test("a blurry photo is refused before it is sent", async ({ page }) => {
  await fakeApi(page, OPEN, UNUSED);
  await page.goto("/#/upload");
  await accept(page).check();
  await chooseFile(page).setInputFiles(image("09_blurry_photo"));
  await expect(page.getByRole("alert")).toContainText("too blurry");
  await expect(read(page)).toBeDisabled();

  await chooseFile(page).setInputFiles({
    name: "broken.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("not a pdf"),
  });
  await expect(page.getByRole("alert")).toContainText("can't be opened");
  await expect(read(page)).toBeDisabled();
});

test("when the reader is down, the invoice can be filled in by hand", async ({ page }) => {
  await fakeApi(page, OPEN, { code: 503, body: { error: "reader_unavailable" } });
  await page.goto("/#/upload");
  await chooseFile(page).setInputFiles(image("01_clean_intra"));
  await accept(page).check();
  await read(page).click();
  await expect(page.getByRole("alert")).toContainText("Your try was not used");
  await page.getByRole("button", { name: "Fill it in by hand" }).click();
  await expect(page.getByText("Filled in by hand.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Grand total" })).toHaveValue("");
});

test("says so when uploads are closed", async ({ page }) => {
  await fakeApi(page, { ...OPEN, open: false }, UNUSED);
  await page.goto("/#/upload");
  await expect(page.getByRole("heading", { name: "Uploads are closed" })).toBeVisible();
  await expect(chooseFile(page)).toBeHidden();
});

test("the upload page fits a phone", async ({ page }) => {
  await fakeApi(page, OPEN, UNUSED);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/#/upload");
  await chooseFile(page).setInputFiles(image("01_clean_intra"));
  await expect(page.getByAltText("The page that will be read")).toBeVisible();
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
});

test("the notice names whoever runs the model", async ({ page }) => {
  for (const [host, words] of [
    ["zerogpu", "Hugging Face does not say whether it keeps anything itself."],
    ["modal", "Modal may keep the result for up to 7 days."],
  ]) {
    await fakeApi(page, { ...OPEN, host }, UNUSED);
    await page.goto("/#/upload");
    await page.reload();
    await expect(page.getByText(words ?? "")).toBeVisible();
  }
});
