import { describe, expect, it } from "vitest";
import { checkInvoice, normaliseInvoice } from "../src/index.ts";
import { cleanInvoice } from "./helpers.ts";

const read = (raw: Record<string, unknown>) => normaliseInvoice(raw).invoice;

describe("numbers", () => {
  it.each([
    ["1,498.50", 1498.5],
    ["₹ 1,23,456.00", 123456],
    ["Rs. 500/-", 500],
    ["-0.40", -0.4],
    [0, 0],
  ])("reads %s", (raw, expected) => {
    expect(read({ grand_total: raw }).grand_total).toBe(expected);
  });
  it.each(["12O5", "1.234,50", "1,2", "approx 500", "19 647"])("drops %s", (raw) => {
    const result = normaliseInvoice({ grand_total: raw });
    expect(result.invoice.grand_total).toBeNull();
    expect(result.dropped).toEqual([{ field: "grand_total", raw }]);
  });
  it("reads a percentage", () => {
    expect(read({ line_items: [{ gst_percent: "18%" }] }).line_items[0]?.gst_percent).toBe(18);
  });
});

describe("dates", () => {
  it.each(["05-11-2026", "05/11/2026", "5.11.26", "5 Nov 2026", "05-November-2026", "2026-11-05"])(
    "reads %s as 5 November",
    (raw) => {
      expect(read({ invoice_date: raw }).invoice_date).toBe("2026-11-05");
    },
  );
  it.each(["31-02-2026", "11/25/2026", "5 Novel 2026", "soon"])("keeps %s to be flagged", (raw) => {
    expect(read({ invoice_date: raw }).invoice_date).toBe(raw);
  });
});

describe("text", () => {
  it("treats blanks and placeholders as unread", () => {
    for (const raw of ["", "  ", "N/A", "null", "-"]) {
      expect(read({ supplier_name: raw }).supplier_name).toBeNull();
    }
  });
  it("tidies GSTINs but does not repair them", () => {
    expect(read({ supplier_gstin: "27zzzct 0001a1zl" }).supplier_gstin).toBe("27ZZZCT0001A1ZL");
    expect(read({ supplier_gstin: "27ZZZCT00O1A1ZL" }).supplier_gstin).toBe("27ZZZCT00O1A1ZL");
  });
  it("accepts HSN codes sent as numbers", () => {
    expect(read({ line_items: [{ hsn: 7326 }] }).line_items[0]?.hsn).toBe("7326");
  });
});

it("leaves a clean invoice unchanged", () => {
  expect(normaliseInvoice(cleanInvoice())).toEqual({ invoice: cleanInvoice(), dropped: [] });
});

it.each([null, undefined, "text", 5, [], {}, { line_items: "none read" }, { line_items: [null] }])(
  "never throws on malformed output: %o",
  (raw) => {
    expect(checkInvoice(normaliseInvoice(raw).invoice).length).toBeGreaterThan(0);
  },
);
