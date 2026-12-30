# GST checks

Deterministic GST checks for one invoice. No network, no storage and no dependencies, so the same code runs in the browser and on Lambda.

```ts
import { checkInvoice, normaliseInvoice } from "@crossfoot/gst-checks";

const { invoice, dropped } = normaliseInvoice(rawModelJson);
const findings = checkInvoice(invoice, { seen: earlierInvoices });
```

`normaliseInvoice` tidies formatting only. A number it cannot read becomes `null` and is listed in `dropped`. An unreadable date is kept as text so that it is flagged.

## Rules

| Code | Severity | Flags |
|---|---|---|
| `missing` | error | A required field or all line items are missing |
| `gstin_invalid` | error | Wrong length, pattern, state code or check character |
| `date_invalid` | error | Not a real day-first date |
| `line_amount` | error | Quantity × rate differs from the amount by more than ₹1 |
| `taxable_total` | error | Lines do not add up to the taxable value, within ₹1 |
| `tax_total` | error | Tax differs from the line rates by more than ₹1 |
| `grand_total` | error | Taxable value, tax and round-off do not give the total, within ₹1 |
| `cgst_sgst_unequal` | error | CGST and SGST differ by more than one paisa |
| `tax_types_mixed` | error | IGST is charged together with CGST or SGST |
| `tax_type_place` | warning | Tax type does not fit the supplier's state and place of supply |
| `gst_rate_unusual` | warning | Not a usual GST rate for the invoice date |
| `hsn_format` | warning | HSN or SAC code is not 4, 6 or 8 digits |
| `invoice_number_format` | warning | Over 16 characters, or a symbol Rule 46 does not allow |
| `duplicate_invoice` | warning | Same supplier, number and financial year as one in `seen` |

When a value is missing, a rule that needs it reports `unchecked`. It never guesses.

## What it cannot tell you
- Whether a GSTIN is registered, or a rate is right for the goods.
- That a partly read invoice number such as `NT/12` is wrong, because it looks valid. A person must confirm it.
- Anything about cess, freight or discounts, which are not read. They can cause a total to be flagged.

## Sources for the rules
- Main rates of 5%, 18% and 40% from 22 September 2025: 56th GST Council press release.
- 28% kept for tobacco and pan masala until 1 February 2026, special rates, HSN lengths and state codes: secondary sources or general knowledge, not confirmed in an official text. The rate, HSN and tax-type rules are warnings, not errors.
- Invoice number format: CGST Rule 46(b), as quoted in search results; the CBIC page could not be opened directly.
