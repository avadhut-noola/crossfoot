import type { Finding, FindingCode, Invoice } from "../src/index.ts";

/** A correct intra-state invoice between fictional companies in Maharashtra. */
export function cleanInvoice(changes: Partial<Invoice> = {}): Invoice {
  return {
    supplier_name: "Testwala Components (Fictional)",
    supplier_gstin: "27ZZZCT0001A1ZL",
    buyer_gstin: "27ZZZCB0002B1Z0",
    invoice_number: "TC/26-27/0101",
    invoice_date: "2026-11-05",
    place_of_supply: "Maharashtra (27)",
    line_items: [
      {
        description: "Bracket",
        hsn: "7326",
        quantity: 120,
        rate: 85,
        gst_percent: 18,
        amount: 10200,
      },
      {
        description: "Gasket",
        hsn: "4016",
        quantity: 60,
        rate: 22.5,
        gst_percent: 18,
        amount: 1350,
      },
    ],
    taxable_value: 11550,
    cgst: 1039.5,
    sgst: 1039.5,
    igst: null,
    round_off: null,
    grand_total: 13629,
    ...changes,
  };
}

/** Changes the first line of the clean invoice. */
export function withLine(changes: Partial<Invoice["line_items"][number]>): Invoice {
  const invoice = cleanInvoice();
  const [first, ...rest] = invoice.line_items;
  if (!first) throw new Error("clean invoice has no lines");
  return { ...invoice, line_items: [{ ...first, ...changes }, ...rest] };
}

export const summary = (findings: Finding[]) =>
  findings.map((f) => `${f.severity} ${f.code} ${f.field}`);

export const ofCode = (findings: Finding[], code: FindingCode) =>
  findings.filter((f) => f.code === code);
