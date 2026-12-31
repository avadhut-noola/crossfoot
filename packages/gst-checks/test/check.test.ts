import { describe, expect, it } from "vitest";
import { checkInvoice, type Invoice } from "../src/index.ts";
import { cleanInvoice, ofCode, summary, withLine } from "./helpers.ts";

const flags = (invoice: Invoice) => summary(checkInvoice(invoice));

it("reports nothing on a correct invoice", () => {
  expect(flags(cleanInvoice())).toEqual([]);
});

it("does not change the invoice", () => {
  const invoice = cleanInvoice();
  const before = structuredClone(invoice);
  checkInvoice(invoice);
  expect(invoice).toEqual(before);
});

describe("required fields", () => {
  it.each([
    "supplier_name",
    "supplier_gstin",
    "buyer_gstin",
    "invoice_number",
    "invoice_date",
    "taxable_value",
    "grand_total",
  ] as const)("flags a missing %s", (field) => {
    expect(flags(cleanInvoice({ [field]: null }))).toContain(`error missing ${field}`);
  });
  it("flags an invoice with no lines", () => {
    expect(flags(cleanInvoice({ line_items: [] }))).toContain("error missing line_items");
  });
});

describe("GSTIN", () => {
  it.each([
    ["wrong check character", "27ZZZCT0001A1ZM"],
    ["too short", "27ZZZCT0001A1Z"],
    ["wrong pattern", "27ZZZCT00O1A1ZL"],
    ["unknown state", "00ZZZCT0001A1ZL"],
  ])("flags a GSTIN with %s", (_, gstin) => {
    expect(flags(cleanInvoice({ supplier_gstin: gstin }))).toContain(
      "error gstin_invalid supplier_gstin",
    );
  });
  it("checks the buyer too", () => {
    expect(flags(cleanInvoice({ buyer_gstin: "27ZZZCB0002B1Z1" }))).toEqual([
      "error gstin_invalid buyer_gstin",
    ]);
  });
});

describe("date", () => {
  it.each(["99-99-2026", "2026-02-30", "11/25/2026"])("flags %s", (invoice_date) => {
    expect(flags(cleanInvoice({ invoice_date }))).toEqual(["error date_invalid invoice_date"]);
  });
  it("accepts a leap day", () => {
    expect(flags(cleanInvoice({ invoice_date: "2028-02-29" }))).toEqual([]);
  });
});

describe("line amount", () => {
  it("allows ₹1 and flags more", () => {
    expect(ofCode(checkInvoice(withLine({ amount: 10201 })), "line_amount")).toEqual([]);
    expect(flags(withLine({ amount: 10201.01 }))).toContain(
      "error line_amount line_items.0.amount",
    );
  });
  it("handles decimals exactly", () => {
    const line = withLine({ quantity: 3, rate: 0.1, amount: 1.3 });
    expect(ofCode(checkInvoice(line), "line_amount")).toEqual([]);
  });
});

describe("totals", () => {
  it("flags a taxable value that is not the sum of the lines", () => {
    const invoice = cleanInvoice({ taxable_value: 11560, grand_total: 13639 });
    expect(flags(invoice)).toEqual(["error taxable_total taxable_value"]);
  });
  it("flags tax that does not match the line rates", () => {
    const invoice = cleanInvoice({ cgst: 1100, sgst: 1100, grand_total: 13750 });
    expect(flags(invoice)).toEqual(["error tax_total cgst"]);
  });
  it("points at CGST, not a printed zero IGST, when CGST is what was charged", () => {
    const invoice = cleanInvoice({ cgst: 1100, sgst: 1100, igst: 0, grand_total: 13750 });
    expect(flags(invoice)).toEqual(["error tax_total cgst"]);
  });
  it("flags a wrong grand total", () => {
    expect(flags(cleanInvoice({ grand_total: 13639 }))).toEqual(["error grand_total grand_total"]);
  });
  it("uses the printed round-off", () => {
    const invoice = { cgst: 1039.5, sgst: 1039.5, round_off: -1.5, grand_total: 13627.5 };
    expect(flags(cleanInvoice(invoice))).toEqual([]);
    expect(flags(cleanInvoice({ ...invoice, round_off: null }))).toEqual([
      "error grand_total grand_total",
    ]);
  });
  it("accepts a tax-free invoice with no tax boxes", () => {
    const invoice = withLine({ gst_percent: 0 });
    invoice.line_items = invoice.line_items.slice(0, 1);
    Object.assign(invoice, { taxable_value: 10200, cgst: null, sgst: null, grand_total: 10200 });
    expect(flags(invoice)).toEqual([]);
  });
});

describe("tax split and type", () => {
  it("allows one odd paisa between CGST and SGST and flags more", () => {
    expect(flags(cleanInvoice({ cgst: 1039.51 }))).toEqual([]);
    expect(flags(cleanInvoice({ cgst: 1039.52 }))).toEqual(["error cgst_sgst_unequal sgst"]);
  });
  it("flags IGST together with CGST and SGST", () => {
    const invoice = cleanInvoice({ cgst: 500, sgst: 500, igst: 1079 });
    expect(flags(invoice)).toContain("error tax_types_mixed igst");
  });
  it("treats a printed zero as no tax of that type", () => {
    expect(flags(cleanInvoice({ igst: 0 }))).toEqual([]);
  });
  it("warns about IGST within one state and mentions the exception", () => {
    const [finding] = checkInvoice(cleanInvoice({ cgst: null, sgst: null, igst: 2079 }));
    expect(finding).toMatchObject({ severity: "warning", code: "tax_type_place", field: "igst" });
    expect(finding?.message).toContain("special economic zone");
  });
  it("warns about CGST and SGST between states", () => {
    expect(flags(cleanInvoice({ place_of_supply: "Karnataka" }))).toEqual([
      "warning tax_type_place cgst",
    ]);
  });
  it("prefers place of supply over the buyer's state", () => {
    const invoice = cleanInvoice({ buyer_gstin: "29ZZZCK0003C1ZK" });
    expect(flags(invoice)).toEqual([]);
  });
  it("falls back to the buyer's state and says so", () => {
    const invoice = cleanInvoice({ buyer_gstin: "29ZZZCK0003C1ZK", place_of_supply: null });
    const [finding] = checkInvoice(invoice);
    expect(finding?.code).toBe("tax_type_place");
    expect(finding?.message).toContain("no place of supply was read");
  });
  it("does not guess from an unclear place of supply", () => {
    expect(flags(cleanInvoice({ place_of_supply: "Karnataka (27)" }))).toEqual([
      "unchecked tax_type_place cgst",
    ]);
  });
});

describe("GST rate", () => {
  const rate = (gst_percent: number, invoice_date: string | null) =>
    ofCode(checkInvoice({ ...withLine({ gst_percent }), invoice_date }), "gst_rate_unusual").length;
  it("accepts current rates and warns about others", () => {
    expect([0, 0.25, 3, 5, 18, 40].map((r) => rate(r, "2026-11-05"))).toEqual([0, 0, 0, 0, 0, 0]);
    expect([8, 1.8, 180].map((r) => rate(r, "2026-11-05"))).toEqual([1, 1, 1]);
  });
  it("accepts 12% and 28% only before they were withdrawn", () => {
    expect([rate(12, "2025-09-21"), rate(12, "2025-09-22"), rate(12, null)]).toEqual([0, 1, 1]);
    expect([rate(28, "2026-01-31"), rate(28, "2026-02-01")]).toEqual([0, 1]);
  });
});

describe("HSN", () => {
  it.each(["7326", "732690", "73269099"])("accepts %s", (hsn) => {
    expect(flags(withLine({ hsn }))).toEqual([]);
  });
  it.each(["73", "73269", "73A6"])("warns about %s", (hsn) => {
    expect(flags(withLine({ hsn }))).toEqual(["warning hsn_format line_items.0.hsn"]);
  });
});

describe("invoice number", () => {
  it("allows 16 characters and warns about 17", () => {
    expect(flags(cleanInvoice({ invoice_number: "TC/26-27/0101234" }))).toEqual([]);
    expect(flags(cleanInvoice({ invoice_number: "TC/26-27/01012345" }))).toEqual([
      "warning invoice_number_format invoice_number",
    ]);
  });
  it("warns about other symbols", () => {
    expect(flags(cleanInvoice({ invoice_number: "TC#101" }))).toHaveLength(1);
  });
  it("cannot catch a partial number that looks valid, so a person must confirm it", () => {
    expect(flags(cleanInvoice({ invoice_number: "NT/12" }))).toEqual([]);
  });
});

describe("duplicates", () => {
  const repeat = (seen: Partial<Invoice>, current: Partial<Invoice> = {}) =>
    ofCode(checkInvoice(cleanInvoice(current), { seen: [cleanInvoice(seen)] }), "duplicate_invoice")
      .length;
  it("warns about the same supplier and number, ignoring letter case", () => {
    expect(repeat({})).toBe(1);
    expect(repeat({ invoice_number: "tc/26-27/0101" })).toBe(1);
  });
  it("allows another supplier, another number or another financial year", () => {
    expect(repeat({ supplier_gstin: "24ZZZCG0004D1ZV" })).toBe(0);
    expect(repeat({ invoice_number: "TC/26-27/0102" })).toBe(0);
    expect(repeat({ invoice_date: "2026-03-31" })).toBe(0);
    expect(repeat({ invoice_date: "2026-04-01" })).toBe(1);
  });
  it("does not match two unreadable suppliers", () => {
    expect(repeat({ supplier_gstin: null }, { supplier_gstin: null })).toBe(0);
  });
});

describe("unreadable values", () => {
  it.each([
    [{ quantity: null }, ["unchecked line_amount line_items.0.amount"]],
    [
      { gst_percent: null },
      ["unchecked gst_rate_unusual line_items.0.gst_percent", "unchecked tax_total cgst"],
    ],
    [
      { amount: null },
      [
        "unchecked line_amount line_items.0.amount",
        "unchecked taxable_total taxable_value",
        "unchecked tax_total cgst",
      ],
    ],
  ])("reports %o as unchecked, which crashed the Python version", (change, expected) => {
    expect(flags(withLine(change))).toEqual(expected);
  });
  it("does not assume that unread tax is zero", () => {
    expect(flags(cleanInvoice({ cgst: null, sgst: null }))).toEqual([
      "unchecked tax_total igst",
      "unchecked grand_total grand_total",
    ]);
  });
  it("says when only half of CGST and SGST was read", () => {
    expect(flags(cleanInvoice({ sgst: null }))).toEqual([
      "unchecked cgst_sgst_unequal sgst",
      "unchecked tax_total cgst",
      "unchecked grand_total grand_total",
    ]);
  });

  it("survives every pair of missing values without inventing an arithmetic error", () => {
    const arithmetic = new Set(["line_amount", "taxable_total", "tax_total", "grand_total"]);
    const lineKeys = ["description", "hsn", "quantity", "rate", "gst_percent", "amount"] as const;
    const topKeys = (Object.keys(cleanInvoice()) as (keyof Invoice)[]).filter(
      (key) => key !== "line_items",
    );
    const blanks = [
      ...topKeys.map((key) => (i: Invoice) => Object.assign(i, { [key]: null })),
      ...lineKeys.map(
        (key) => (i: Invoice) => Object.assign(i.line_items[0] ?? {}, { [key]: null }),
      ),
    ];
    for (const first of blanks) {
      for (const second of blanks) {
        const invoice = cleanInvoice();
        first(invoice);
        second(invoice);
        const wrong = checkInvoice(invoice).filter(
          (f) => f.severity === "error" && arithmetic.has(f.code),
        );
        expect(wrong).toEqual([]);
      }
    }
  });
});
