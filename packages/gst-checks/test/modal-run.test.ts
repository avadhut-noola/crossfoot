import { expect, it } from "vitest";
import run from "../../../eval/runs/2026-12-31-modal.json" with { type: "json" };
import { checkInvoice, normaliseInvoice } from "../src/index.ts";
import { summary } from "./helpers.ts";

const EXPECTED: Record<string, string[]> = {
  "01_clean_intra": [],
  "02_clean_inter": [],
  "03_mixed_rates": [],
  "04_missing_gstin": ["error missing supplier_gstin"],
  "05_wrong_total": ["error grand_total grand_total"],
  "06_wrong_tax_type": ["warning tax_type_place cgst"],
  "07_bad_gstin_check": ["error gstin_invalid supplier_gstin"],
  "08_scan_skewed": [],
  "10_smudged_number": ["error missing grand_total"],
};

const flags = (raw: unknown) =>
  summary(checkInvoice(normaliseInvoice(raw).invoice)).filter((f) => !f.startsWith("unchecked"));

it.each(Object.entries(EXPECTED))(
  "finds the planted fault in Patram's read of %s",
  (name, want) => {
    expect(flags(run.reads.v2[name as keyof typeof run.reads.v2].data)).toEqual(want);
  },
);

it("flags the values Patram invented for the blurry photo", () => {
  const errors = flags(run.reads.v2["09_blurry_photo"].data).filter((f) => f.startsWith("error"));
  expect(errors).toHaveLength(5);
});
