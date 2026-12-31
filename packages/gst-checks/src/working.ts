import { formatRupees, toPaise } from "./money.ts";
import type { Invoice } from "./types.ts";

export interface Working {
  code: "taxable_total" | "tax_total" | "grand_total";
  /** The sum in words and figures. A question mark stands for a value that was not read. */
  terms: string;
  /** Both in paise. Null when a value is missing. */
  expected: number | null;
  printed: number | null;
}

const MAX_TERMS = 5;

/** Shows how each total is worked out, for people. `checkInvoice` alone decides what is wrong. */
export function workings(invoice: Invoice): Working[] {
  const lines = invoice.line_items;
  const paise = (value: number | null) => (value === null ? null : toPaise(value));
  const show = (value: number | null) => (value === null ? "?" : formatRupees(value));
  const total = (values: (number | null)[]) =>
    values.reduce((sum, value) => (sum === null || value === null ? null : sum + value), 0);

  const amounts = lines.map(({ amount }) => paise(amount));
  const lineSum = lines.length ? total(amounts) : null;

  // Lines with the same rate are taxed together.
  const byRate = new Map<number | null, (number | null)[]>();
  lines.forEach(({ gst_percent: rate }, i) => {
    byRate.set(rate, [...(byRate.get(rate) ?? []), amounts[i] ?? null]);
  });
  const groups = [...byRate].map(([rate, values]) => ({ rate, base: total(values) }));
  const expectedTax = lines.length
    ? total(
        groups.map(({ rate, base }) =>
          rate === null || base === null ? null : (base * rate) / 100,
        ),
      )
    : null;

  const taxes = (["cgst", "sgst", "igst"] as const)
    .map((field) => ({ name: field.toUpperCase(), value: paise(invoice[field]) }))
    .filter(({ value }) => value !== null);
  const taxFree = lines.length > 0 && lines.every(({ gst_percent }) => gst_percent === 0);
  const halfRead = (invoice.cgst === null) !== (invoice.sgst === null);
  const tax = halfRead || (!taxes.length && !taxFree) ? null : total(taxes.map((t) => t.value));

  const taxable = paise(invoice.taxable_value);
  const roundOff = paise(invoice.round_off) ?? 0;
  return [
    {
      code: "taxable_total",
      terms:
        amounts.length > MAX_TERMS
          ? `${amounts.length} line amounts`
          : amounts.map(show).join(" + ") || "?",
      expected: lineSum,
      printed: taxable,
    },
    {
      code: "tax_total",
      terms: groups.map(({ rate, base }) => `${rate ?? "?"}% of ${show(base)}`).join(" + ") || "?",
      expected: expectedTax === null ? null : Math.round(expectedTax),
      printed: tax,
    },
    {
      code: "grand_total",
      terms: [
        show(taxable),
        ...(tax === null
          ? ["tax ?"]
          : taxes.filter((t) => t.value).map((t) => `${t.name} ${show(t.value)}`)),
        ...(roundOff ? [`round-off ${show(roundOff)}`] : []),
      ].join(" + "),
      expected: total([taxable, tax, roundOff]),
      printed: paise(invoice.grand_total),
    },
  ];
}
