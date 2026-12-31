import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const read = (name: string) => readFileSync(`${import.meta.dirname}/../src/${name}`, "utf8");
const css = read("style.css").replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = read("tokens.css");
const rules = [...css.matchAll(/([a-z-]+):\s*([^;{}]+);/g)].map(([, name = "", value = ""]) => ({
  name,
  value: value.replace(/\s+/g, " ").trim(),
}));

test("the styles use only the design system's colours", () => {
  expect(css.match(/#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(/gi)).toBeNull();
});

test("the styles use only the design system's sizes and spacing", () => {
  const checked = rules.filter(({ name }) =>
    /^(font-size|font|border-radius|(row-|column-)?gap|(padding|margin)(-\w+)*)$/.test(name),
  );
  expect(checked.length).toBeGreaterThan(50);
  // 2px and less is for borders and fine alignment.
  const oneOff = checked.filter(({ value }) =>
    [...value.matchAll(/([\d.]+)(px|r?em)\b/g)].some(
      ([, n, unit]) => unit !== "px" || Number(n) > 2,
    ),
  );
  expect(oneOff).toEqual([]);
});

test("every design value used exists, and every one defined is used", () => {
  const names = (text: string, pattern: RegExp) =>
    new Set([...text.matchAll(pattern)].map(([, name]) => name));
  const used = names(css + tokens, /var\((--[\w-]+)\)/g);
  const defined = names(tokens, /^\s*(--[\w-]+):/gm);
  expect([...used].sort()).toEqual([...defined].sort());
});

test("screens use the shared buttons", () => {
  // The finding button is a whole card, so it is the one exception.
  const own = ["App", "Home", "ReviewScreen", "UploadScreen"].flatMap(
    (name) => read(`${name}.tsx`).match(/<button\b/g) ?? [],
  );
  expect(own).toHaveLength(1);
});
