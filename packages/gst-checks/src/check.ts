import { financialYear, parseDate } from "./dates.ts";
import { gstinProblem, gstinState } from "./gstin.ts";
import { formatRupees, toPaise } from "./money.ts";
import { parseStateCode, stateName } from "./states.ts";
import type { Finding, FindingCode, Invoice, SeenInvoice, Severity } from "./types.ts";

/** Totals may differ by up to ₹1, because invoices round tax and totals differently. */
export const TOTAL_TOLERANCE_PAISE = 100;
/** CGST and SGST are the same tax split in two, so only an odd paisa may differ. */
export const SPLIT_TOLERANCE_PAISE = 1;

const REQUIRED = {
  supplier_name: "Supplier name",
  supplier_gstin: "Supplier GSTIN",
  buyer_gstin: "Buyer GSTIN",
  invoice_number: "Invoice number",
  invoice_date: "Invoice date",
  taxable_value: "Taxable value",
  grand_total: "Grand total",
} as const;

/** 5, 18 and 40 are the main rates from 22 September 2025; the small ones are special cases. */
const CURRENT_RATES = new Set([0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 18, 40]);
/** Main rates that were withdrawn, with the first date they became unusual. */
const WITHDRAWN_RATES = new Map([
  [12, "2025-09-22"],
  [28, "2026-02-01"],
]);

const near = (a: number, b: number, tolerance = TOTAL_TOLERANCE_PAISE) =>
  Math.abs(a - b) <= tolerance;
const paise = (value: number | null) => (value === null ? null : toPaise(value));

/** Adds values, or returns null if any of them is unknown. */
function sum(values: (number | null)[]): number | null {
  let total = 0;
  for (const value of values) {
    if (value === null) return null;
    total += value;
  }
  return total;
}

export interface CheckOptions {
  /** Other invoices already checked in this session. Leave the current one out. */
  seen?: readonly SeenInvoice[];
}

/** Runs every GST rule. It never throws on missing values and never changes the invoice. */
export function checkInvoice(invoice: Invoice, options: CheckOptions = {}): Finding[] {
  const findings: Finding[] = [];
  const add = (severity: Severity, code: FindingCode, field: string, message: string) => {
    findings.push({ severity, code, field, message });
  };

  for (const [field, label] of Object.entries(REQUIRED)) {
    const value = invoice[field as keyof typeof REQUIRED];
    if (value === null || value === "") {
      add("error", "missing", field, `${label} is missing or unreadable.`);
    }
  }
  if (invoice.line_items.length === 0) {
    add("error", "missing", "line_items", "No line items were read.");
  }

  for (const field of ["supplier_gstin", "buyer_gstin"] as const) {
    const problem = invoice[field] ? gstinProblem(invoice[field]) : null;
    if (problem) add("error", "gstin_invalid", field, `${REQUIRED[field]} ${problem}.`);
  }

  const date = invoice.invoice_date ? parseDate(invoice.invoice_date) : null;
  if (invoice.invoice_date && date === null) {
    const message = `"${invoice.invoice_date}" is not a real day-first date.`;
    add("error", "date_invalid", "invoice_date", message);
  }

  checkInvoiceNumber();
  checkLines();
  checkTotals();
  checkPlaceOfSupply();
  return findings;

  function checkInvoiceNumber() {
    const number = invoice.invoice_number;
    if (!number) return;
    if (!/^[A-Za-z0-9/-]{1,16}$/.test(number)) {
      const message = "Rule 46 allows up to 16 letters, digits, hyphens and slashes.";
      add("warning", "invoice_number_format", "invoice_number", message);
    }
    const repeat = options.seen?.some((other) => {
      const sameNumber = other.invoice_number?.toUpperCase() === number.toUpperCase();
      const sameSupplier =
        invoice.supplier_gstin !== null && other.supplier_gstin === invoice.supplier_gstin;
      if (!sameNumber || !sameSupplier) return false;
      // Numbers may restart each financial year. If a date is unknown, still ask a person to look.
      const otherDate = other.invoice_date ? parseDate(other.invoice_date) : null;
      return !date || !otherDate || financialYear(date) === financialYear(otherDate);
    });
    if (repeat) {
      const message = "This supplier and invoice number were already checked in this session.";
      add("warning", "duplicate_invoice", "invoice_number", message);
    }
  }

  function checkLines() {
    invoice.line_items.forEach((line, i) => {
      const at = `line_items.${i}`;
      const name = `Line ${i + 1}`;
      if (line.quantity === null || line.rate === null || line.amount === null) {
        const message = `${name}: could not check the amount, because a value is missing.`;
        add("unchecked", "line_amount", `${at}.amount`, message);
      } else {
        const expected = toPaise(line.quantity * line.rate);
        const actual = toPaise(line.amount);
        if (!near(expected, actual)) {
          const message = `${name}: quantity × rate is ${formatRupees(expected)}, but the amount is ${formatRupees(actual)}. A discount may explain this.`;
          add("error", "line_amount", `${at}.amount`, message);
        }
      }

      const rate = line.gst_percent;
      if (rate === null) {
        const message = `${name}: could not check the GST rate, because it is missing.`;
        add("unchecked", "gst_rate_unusual", `${at}.gst_percent`, message);
      } else {
        const withdrawn = WITHDRAWN_RATES.get(rate);
        const usual = withdrawn ? date !== null && date < withdrawn : CURRENT_RATES.has(rate);
        if (!usual) {
          const reason = withdrawn
            ? `is unusual from ${withdrawn}, or when the date is unknown`
            : "is not a usual GST rate";
          add("warning", "gst_rate_unusual", `${at}.gst_percent`, `${name}: ${rate}% ${reason}.`);
        }
      }

      if (line.hsn === null) {
        const message = `${name}: could not check the HSN or SAC code, because it is missing.`;
        add("unchecked", "hsn_format", `${at}.hsn`, message);
      } else if (!/^(\d{4}|\d{6}|\d{8})$/.test(line.hsn)) {
        const message = `${name}: HSN or SAC codes normally have 4, 6 or 8 digits.`;
        add("warning", "hsn_format", `${at}.hsn`, message);
      }
    });
  }

  function checkTotals() {
    const lines = invoice.line_items;
    const taxable = paise(invoice.taxable_value);
    const [cgst, sgst, igst] = [paise(invoice.cgst), paise(invoice.sgst), paise(invoice.igst)];
    const total = paise(invoice.grand_total);

    if (lines.length > 0) {
      const lineSum = sum(lines.map((line) => paise(line.amount)));
      if (lineSum === null || taxable === null) {
        const message = "Could not compare the taxable value with the lines; a value is missing.";
        add("unchecked", "taxable_total", "taxable_value", message);
      } else if (!near(lineSum, taxable)) {
        const message = `The lines add up to ${formatRupees(lineSum)}, but the taxable value is ${formatRupees(taxable)}. Freight or a discount may explain this.`;
        add("error", "taxable_total", "taxable_value", message);
      }
    }

    const expectedTax =
      lines.length === 0
        ? null
        : sum(
            lines.map((line) =>
              line.amount === null || line.gst_percent === null
                ? null
                : (toPaise(line.amount) * line.gst_percent) / 100,
            ),
          );

    const halfRead = (cgst === null) !== (sgst === null);
    if (halfRead) {
      const field = cgst === null ? "cgst" : "sgst";
      const message = "Only one of CGST and SGST was read, so they could not be compared.";
      add("unchecked", "cgst_sgst_unequal", field, message);
    } else if (cgst !== null && sgst !== null && !near(cgst, sgst, SPLIT_TOLERANCE_PAISE)) {
      const message = `CGST is ${formatRupees(cgst)} but SGST is ${formatRupees(sgst)}. They should be equal.`;
      add("error", "cgst_sgst_unequal", "sgst", message);
    }
    if (igst && (cgst || sgst)) {
      const message =
        "IGST and CGST/SGST are both charged. An invoice should use one or the other.";
      add("error", "tax_types_mixed", "igst", message);
    }

    // No tax box at all is only certain to mean zero tax when every line is 0%.
    const noTaxRead = cgst === null && sgst === null && igst === null;
    const taxFree = lines.length > 0 && lines.every((line) => line.gst_percent === 0);
    const tax =
      halfRead || (noTaxRead && !taxFree) ? null : (cgst ?? 0) + (sgst ?? 0) + (igst ?? 0);
    const taxField = igst !== null || cgst === null ? "igst" : "cgst";

    if (tax === null || expectedTax === null) {
      const message = "Could not check the tax amount, because a value is missing.";
      add("unchecked", "tax_total", taxField, message);
    } else if (!near(expectedTax, tax)) {
      const message = `The line rates give ${formatRupees(Math.round(expectedTax))} tax, but the invoice charges ${formatRupees(tax)}.`;
      add("error", "tax_total", taxField, message);
    }

    if (total === null || taxable === null || tax === null) {
      const message = "Could not check the grand total, because a value is missing.";
      add("unchecked", "grand_total", "grand_total", message);
    } else {
      const expected = taxable + tax + (paise(invoice.round_off) ?? 0);
      if (!near(expected, total)) {
        const message = `Taxable value plus tax is ${formatRupees(expected)}, but the grand total is ${formatRupees(total)}. Cess, freight or a discount may explain this; Crossfoot does not read those.`;
        add("error", "grand_total", "grand_total", message);
      }
    }
  }

  function checkPlaceOfSupply() {
    const chargesIgst = Boolean(invoice.igst);
    const chargesLocal = Boolean(invoice.cgst || invoice.sgst);
    if (!chargesIgst && !chargesLocal) return;

    const supplier = gstinState(invoice.supplier_gstin);
    const printed = invoice.place_of_supply;
    const place = printed ? parseStateCode(printed) : gstinState(invoice.buyer_gstin);
    const field = chargesIgst ? "igst" : "cgst";
    if (supplier === null || place === null) {
      const message =
        "Could not check the tax type, because the supplier's or buyer's state is unclear.";
      add("unchecked", "tax_type_place", field, message);
      return;
    }
    const basis = printed
      ? `place of supply ${stateName(place)}`
      : `buyer's state ${stateName(place)}, used because no place of supply was read`;
    const route = `Supplier is in ${stateName(supplier)}; ${basis}.`;
    if (supplier === place && chargesIgst) {
      const message = `IGST is charged within one state. ${route} This is correct only in special cases, such as a special economic zone.`;
      add("warning", "tax_type_place", field, message);
    }
    if (supplier !== place && chargesLocal) {
      const message = `CGST/SGST is charged between two states, where IGST is expected. ${route}`;
      add("warning", "tax_type_place", "cgst", message);
    }
  }
}
