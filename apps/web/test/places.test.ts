import { expect, it } from "vitest";
import { placeOf } from "../src/places.ts";
import { LABELS, LINE_LABELS, startReview } from "../src/review.ts";
import { samples } from "../src/samples.ts";

it("places every value that is printed on a sample, inside the image", () => {
  for (const { id, raw } of samples) {
    const { original } = startReview(raw);
    // The blurry photo is left out: Patram invented taxes that are not printed on it.
    const header = Object.entries(original.header)
      .filter(([, value]) => value && id !== "09_blurry_photo")
      .map(([field]) => field);
    const lines = original.lines.flatMap((_, i) =>
      Object.keys(LINE_LABELS).map((field) => `line_items.${i}.${field}`),
    );
    for (const field of [...header, ...lines, "supplier_gstin", "grand_total"]) {
      const place = placeOf(id, field);
      expect(place, `${id} ${field}`).not.toBeNull();
      if (!place) continue;
      const { around, image } = place;
      expect(around.x).toBeGreaterThanOrEqual(0);
      expect(around.y).toBeGreaterThanOrEqual(0);
      expect(around.x + around.width).toBeLessThanOrEqual(image.width);
      expect(around.y + around.height).toBeLessThanOrEqual(image.height);
    }
  }
});

it("shows no place for a value that is not printed, or for an upload", () => {
  expect(placeOf("09_blurry_photo", "cgst")).toBeNull();
  expect(placeOf("01_clean_intra", "round_off")).toBeNull();
  expect(placeOf("01_clean_intra", "line_items.3.amount")).toBeNull();
  for (const field of Object.keys(LABELS)) expect(placeOf("upload-1", field)).toBeNull();
});
