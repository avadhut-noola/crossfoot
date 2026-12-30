import { parseDate } from "./dates.ts";
import type { Invoice, LineItem } from "./types.ts";

/** A value the model returned that could not be used and was set to null. */
export interface DroppedValue {
  field: string;
  raw: string;
}

export interface Normalised {
  invoice: Invoice;
  dropped: DroppedValue[];
}

const BLANK = new Set(["", "-", "--", "null", "none", "n/a", "na", "nil"]);
const NUMBER = /^-?(\d+|\d{1,3}(,\d{2,3})+)(\.\d+)?$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Turns raw model JSON into an Invoice. It only tidies formatting: it never calculates, repairs or
 * fills in a value. Anything it cannot read becomes null and is listed in `dropped`.
 */
export function normaliseInvoice(raw: unknown): Normalised {
  const source = isObject(raw) ? raw : {};
  const dropped: DroppedValue[] = [];
  const drop = (field: string, value: unknown) => {
    dropped.push({ field, raw: typeof value === "string" ? value : (JSON.stringify(value) ?? "") });
    return null;
  };

  const text = (value: unknown, field: string): string | null => {
    if (value === null || value === undefined) return null;
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    if (typeof value !== "string") return drop(field, value);
    const clean = value.trim().replace(/\s+/g, " ");
    return BLANK.has(clean.toLowerCase()) ? null : clean;
  };

  const number = (value: unknown, field: string): number | null => {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : drop(field, value);
    if (typeof value !== "string") return drop(field, value);
    if (BLANK.has(value.trim().toLowerCase())) return null;
    const clean = value
      .trim()
      .replace(/^(-?)\s*(₹|rs\.?|inr)\s*/i, "$1")
      .replace(/\s*(%|\/-)$/, "");
    return NUMBER.test(clean) ? Number(clean.replace(/,/g, "")) : drop(field, value);
  };

  const code = (value: unknown, field: string) =>
    text(value, field)?.replace(/\s/g, "").toUpperCase() ?? null;

  const rawItems = source.line_items;
  if (rawItems !== null && rawItems !== undefined && !Array.isArray(rawItems)) {
    drop("line_items", rawItems);
  }
  const line_items: LineItem[] = (Array.isArray(rawItems) ? rawItems : []).map((item, i) => {
    const at = `line_items.${i}`;
    if (!isObject(item)) drop(at, item);
    const line = isObject(item) ? item : {};
    return {
      description: text(line.description, `${at}.description`),
      hsn: text(line.hsn, `${at}.hsn`),
      quantity: number(line.quantity, `${at}.quantity`),
      rate: number(line.rate, `${at}.rate`),
      gst_percent: number(line.gst_percent, `${at}.gst_percent`),
      amount: number(line.amount, `${at}.amount`),
    };
  });

  const date = text(source.invoice_date, "invoice_date");
  const invoice: Invoice = {
    supplier_name: text(source.supplier_name, "supplier_name"),
    supplier_gstin: code(source.supplier_gstin, "supplier_gstin"),
    buyer_gstin: code(source.buyer_gstin, "buyer_gstin"),
    invoice_number: text(source.invoice_number, "invoice_number"),
    invoice_date: date === null ? null : (parseDate(date) ?? date),
    place_of_supply: text(source.place_of_supply, "place_of_supply"),
    line_items,
    taxable_value: number(source.taxable_value, "taxable_value"),
    cgst: number(source.cgst, "cgst"),
    sgst: number(source.sgst, "sgst"),
    igst: number(source.igst, "igst"),
    round_off: number(source.round_off, "round_off"),
    grand_total: number(source.grand_total, "grand_total"),
  };
  return { invoice, dropped };
}
