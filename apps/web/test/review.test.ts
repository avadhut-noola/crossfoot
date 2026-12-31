import { describe, expect, it } from "vitest";
import { canExport, fileName, toJson, toSheets } from "../src/export.ts";
import {
  type Action,
  CONFIRM_FIELDS,
  changes,
  evaluate,
  fieldLabel,
  type Review,
  reduceReview,
  startReview,
} from "../src/review.ts";
import { samples, source } from "../src/samples.ts";

const open = (id: string) => startReview(samples.find((sample) => sample.id === id)?.raw);
const apply = (review: Review, ...actions: Action[]) => actions.reduce(reduceReview, review);
const errors = (review: Review) =>
  evaluate(review.values)
    .issues.filter(({ severity }) => severity === "error")
    .map(({ code, field }) => `${code} ${field}`);

it("has an image and a saved read for all 10 samples", () => {
  expect(samples).toHaveLength(10);
  for (const { image, raw } of samples) {
    expect(image).toBeTruthy();
    expect(raw).toBeTruthy();
  }
});

describe("correcting", () => {
  it("clears a finding when the value is fixed", () => {
    const review = open("05_wrong_total");
    expect(errors(review)).toEqual(["grand_total grand_total"]);
    const fixed = apply(review, { type: "header", field: "grand_total", value: "19,647.00" });
    expect(errors(fixed)).toEqual([]);
    expect(changes(fixed)).toEqual([
      { field: "grand_total", original: "20,547.00", final: "19,647.00" },
    ]);
  });

  it("reports text that is not a number once, and exports it as blank", () => {
    const review = apply(open("01_clean_intra"), {
      type: "header",
      field: "grand_total",
      value: "19,64O",
    });
    expect(errors(review)).toEqual(["not_readable grand_total"]);
    expect(evaluate(review.values).invoice.grand_total).toBeNull();
  });

  it("adds and removes lines and records both", () => {
    const start = open("01_clean_intra");
    const removed = apply(start, { type: "remove-line", id: "read-0" });
    expect(errors(removed)).toContain("taxable_total taxable_value");
    const added = apply(removed, { type: "add-line" }, { type: "add-line" });
    const ids = added.values.lines.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const edited = apply(added, { type: "line", id: "added-1", field: "hsn", value: "7326" });
    expect(changes(edited).map(({ field }) => field)).toEqual([
      "line_items.2.hsn",
      "line_items (removed)",
    ]);
  });

  it("puts removed lines back where they were, latest first", () => {
    const start = open("01_clean_intra");
    const removed = apply(
      start,
      { type: "remove-line", id: "read-0" },
      { type: "remove-line", id: "read-1" },
      { type: "header", field: "supplier_name", value: "New name" },
    );
    const one = apply(removed, { type: "restore-line" });
    expect(one.values.lines.map(({ id }) => id)).toEqual(["read-1", "read-2"]);
    const both = apply(one, { type: "restore-line" }, { type: "restore-line" });
    expect(both.values.lines).toEqual(start.values.lines);
    expect(changes(both).map(({ field }) => field)).toEqual(["supplier_name"]);
  });

  it("never gives a new line the id of a removed one", () => {
    const review = apply(
      open("01_clean_intra"),
      { type: "add-line" },
      { type: "remove-line", id: "added-1" },
      { type: "add-line" },
      { type: "restore-line" },
    );
    const ids = review.values.lines.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("clears everything on reset, and can bring it back until the next action", () => {
    const start = open("01_clean_intra");
    const edited = apply(
      start,
      { type: "header", field: "supplier_name", value: "New name" },
      { type: "confirm", field: "grand_total", on: true },
    );
    const cleared = apply(edited, { type: "reset" });
    expect({ ...cleared, beforeReset: null }).toEqual(start);
    expect(apply(cleared, { type: "undo-reset" })).toEqual(edited);
    const moved = apply(cleared, { type: "confirm", field: "buyer_gstin", on: true });
    expect(apply(moved, { type: "undo-reset" })).toEqual(moved);
  });

  it("survives a model answer that is not an invoice", () => {
    for (const raw of [null, "text", { line_items: "none" }, { line_items: [null, 3] }]) {
      expect(errors(startReview(raw)).length).toBeGreaterThan(0);
    }
  });
});

describe("confirming", () => {
  const confirmAll = (review: Review) =>
    apply(
      review,
      ...CONFIRM_FIELDS.map((field) => ({ type: "confirm", field, on: true }) as const),
    );

  it("needs all four key fields, even when nothing is flagged", () => {
    const review = open("01_clean_intra");
    expect(canExport(review)).toBe(false);
    const all = confirmAll(review);
    expect(canExport(all)).toBe(true);
    expect(canExport(apply(all, { type: "confirm", field: "grand_total", on: false }))).toBe(false);
  });

  it("asks again when a confirmed value changes", () => {
    const review = apply(confirmAll(open("10_smudged_number")), {
      type: "header",
      field: "invoice_number",
      value: "NT/1234",
    });
    expect(review.confirmed).not.toContain("invoice_number");
    expect(canExport(review)).toBe(false);
  });
});

describe("exporting", () => {
  it("includes the invoice, changes, open findings and source", () => {
    const review = apply(open("05_wrong_total"), {
      type: "confirm",
      field: "grand_total",
      on: true,
    });
    const result = evaluate(review.values);
    const json = toJson(review, result, source, new Date("2026-12-31T00:00:00Z"));
    expect(json.invoice.grand_total).toBe(20547);
    expect(json.invoice.invoice_date).toBe("2026-11-24");
    expect(json.review.confirmed_by_person).toEqual(["grand_total"]);
    expect(json.review.open_findings).toHaveLength(1);
    expect(json.source.model_id).toBe("bharatgenai/Patram1.5-7B");
    expect(fileName(result, "json")).toBe("crossfoot-TC-26-27-0115.json");
  });

  it("writes numbers as numbers and text that looks like a formula as text", () => {
    const review = apply(open("01_clean_intra"), {
      type: "header",
      field: "supplier_name",
      value: "=1+1",
    });
    const [invoice, lines] = toSheets(review, evaluate(review.values), source);
    expect(invoice?.data[1]).toEqual([
      "Supplier name",
      "=1+1",
      "Testwala Components (Fictional)",
      null,
    ]);
    expect(lines?.data[1]).toEqual(["Steel bracket 40mm", "7326", 120, 85, 18, 10200]);
  });
});

it("names fields for people", () => {
  expect(fieldLabel("line_items.0.gst_percent")).toBe("Line 1, GST %");
  expect(fieldLabel("line_items.1.rate")).toBe("Line 2, rate");
  expect(fieldLabel("line_items")).toBe("Line items");
});

it("warns about a repeat of an exported invoice", () => {
  const { values } = open("01_clean_intra");
  const { invoice } = evaluate(values);
  expect(evaluate(values, [invoice]).issues.map(({ code }) => code)).toEqual(["duplicate_invoice"]);
});
