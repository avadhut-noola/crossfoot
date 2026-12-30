/** Rupee amounts are plain numbers here; the checks convert them to whole paise. */
export interface LineItem {
  description: string | null;
  hsn: string | null;
  quantity: number | null;
  rate: number | null;
  gst_percent: number | null;
  amount: number | null;
}

/** `null` means the value was absent or unreadable. It is never a guess. */
export interface Invoice {
  supplier_name: string | null;
  supplier_gstin: string | null;
  buyer_gstin: string | null;
  invoice_number: string | null;
  /** ISO `YYYY-MM-DD` when understood; otherwise the text as read, so it can be flagged. */
  invoice_date: string | null;
  place_of_supply: string | null;
  line_items: LineItem[];
  taxable_value: number | null;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  round_off: number | null;
  grand_total: number | null;
}

/** `unchecked` means a rule could not run because it needed a missing value. */
export type Severity = "error" | "warning" | "unchecked";

export type FindingCode =
  | "missing"
  | "gstin_invalid"
  | "date_invalid"
  | "line_amount"
  | "taxable_total"
  | "tax_total"
  | "grand_total"
  | "cgst_sgst_unequal"
  | "tax_types_mixed"
  | "tax_type_place"
  | "gst_rate_unusual"
  | "hsn_format"
  | "invoice_number_format"
  | "duplicate_invoice";

export interface Finding {
  code: FindingCode;
  severity: Severity;
  /** Field to highlight, such as `grand_total` or `line_items.0.amount`. */
  field: string;
  message: string;
}

/** Enough about an invoice already seen in this session to spot a repeat. */
export type SeenInvoice = Pick<Invoice, "supplier_gstin" | "invoice_number" | "invoice_date">;
