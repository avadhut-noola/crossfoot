import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const PHOTO = `${import.meta.dirname}/../../../eval/images/09_blurry_photo.png`;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

/** Every screen, in the state with the most on it. */
const SCREENS: Record<string, (page: Page) => Promise<unknown>> = {
  home: (page) => page.goto("/"),
  review: async (page) => {
    await page.goto("/#/05_wrong_total");
    await page.getByRole("textbox", { name: "Grand total" }).fill("19,600");
    await page.getByRole("button", { name: /Excel$/ }).click();
  },
  finished: async (page) => {
    await page.goto("/#/01_clean_intra");
    for (const box of await page.getByRole("checkbox").all()) await box.check();
    await page.getByRole("button", { name: /Excel$/ }).click();
    await expect(page.getByRole("heading", { name: "Invoice exported" })).toBeVisible();
  },
  upload: async (page) => {
    await page.goto("/#/upload");
    await page.getByLabel("Choose a PDF or a photo").setInputFiles(PHOTO);
    await expect(page.getByRole("alert")).toContainText("too blurry");
  },
  spot: (page) => page.goto("/#/spot"),
};

for (const [name, open] of Object.entries(SCREENS)) {
  for (const width of [1366, 375]) {
    test(`${name} has no accessibility problems at ${width} px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(" | ")}`),
      ).toEqual([]);
    });
  }

  // 320 by 256 is what a 1280 by 1024 screen shows at 400% zoom.
  test(`${name} can be used at 400% zoom`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 256 });
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    // Pinned bars leave no room for the form on a screen this short.
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll("body *")]
          .filter((e) => ["sticky", "fixed"].includes(getComputedStyle(e).position))
          .filter((e) => e.getBoundingClientRect().height > 0)
          .map(({ className }) => className),
      ),
    ).toEqual([]);
  });

  test(`${name} shows where the keyboard is, and nothing hides it`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page);
    // Start again from the top of the page, wherever the last press was.
    await page.evaluate(() => {
      document.body.tabIndex = -1;
      document.body.focus();
      document.body.removeAttribute("tabindex");
    });
    const problems: string[] = [];
    let steps = 0;
    for (; steps < 80; steps++) {
      await page.keyboard.press("Tab");
      const state = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;
        if (element.hasAttribute("data-seen")) return null;
        element.setAttribute("data-seen", "");
        const box = element.getBoundingClientRect();
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        const style = getComputedStyle(element);
        return {
          name: element.outerHTML.slice(0, 120),
          covered: !top || !(element.contains(top) || top.contains(element)),
          ring: style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) >= 2,
        };
      });
      if (!state) break;
      if (state.covered) problems.push(`covered: ${state.name}`);
      if (!state.ring) problems.push(`no ring: ${state.name}`);
    }
    expect(problems).toEqual([]);
    expect(steps).toBeGreaterThan(3);
  });
}

test("the line above the headline settles, changes on a press and keeps still if asked", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  const line = page.locator(".aside");
  await expect(line.locator(".jumble")).toHaveText("Psst. This one is off by ₹900.");
  const seen = new Set<string>();
  for (let press = 0; press < 6; press++) {
    await line.press("Enter");
    const text = (await line.locator(".visually-hidden").textContent()) ?? "";
    await expect(line.locator(".jumble")).toHaveText(text);
    // One line, not cut off, even on the narrowest phone.
    expect(
      await line.locator(".joke").evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(0);
    seen.add(text);
  }
  expect(seen.size).toBe(6);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await line.press("Enter");
  await expect(line.locator(".jumble")).toHaveText("₹900 buys a lot of chai.", {
    timeout: 100,
  });
});
