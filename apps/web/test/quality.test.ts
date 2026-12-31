// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { findProblem } from "../src/quality.ts";

const folder = new URL("../../../eval/images/", import.meta.url);

function load(file: string) {
  const { data, width, height } = PNG.sync.read(readFileSync(new URL(file, folder)));
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) {
    const [r = 0, g = 0, b = 0] = data.subarray(i * 4, i * 4 + 3);
    grey[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return { grey, width, height };
}

/** Averages each pixel with its neighbours along the row, like a small camera shake. */
function shake(grey: Uint8Array, width: number, reach: number) {
  return grey.map((_, i) => {
    const x = i % width;
    const from = i - Math.min(reach, x);
    const to = i + Math.min(reach, width - 1 - x);
    let sum = 0;
    for (let k = from; k <= to; k++) sum += grey[k] ?? 0;
    return sum / (to - from + 1);
  });
}

describe("sample invoices", () => {
  it.each(readdirSync(folder).filter((file) => file.endsWith(".png")))("%s", (file) => {
    const { grey, width, height } = load(file);
    const expected = file === "09_blurry_photo.png" ? "too_blurry" : null;
    expect(findProblem(grey, width, height)).toBe(expected);
  });
});

describe("altered samples", () => {
  const { grey, width, height } = load("01_clean_intra.png");

  it("rejects a shaken photo", () => {
    expect(findProblem(shake(grey, width, 3), width, height)).toBe("too_blurry");
  });
  it("rejects a dark photo but accepts a dim one", () => {
    expect(
      findProblem(
        grey.map((v) => v * 0.12),
        width,
        height,
      ),
    ).toBe("too_dark");
    expect(
      findProblem(
        grey.map((v) => v * 0.45),
        width,
        height,
      ),
    ).toBeNull();
  });
  it("rejects a blank page and a thumbnail", () => {
    expect(
      findProblem(
        grey.map(() => 255),
        width,
        height,
      ),
    ).toBe("no_text");
    expect(findProblem(new Uint8Array(400 * 600), 400, 600)).toBe("too_small");
  });
});
