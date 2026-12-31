import { expect, it } from "vitest";
import run from "../../../eval/runs/2026-12-31-modal.json";
import {
  checkInvoice,
  type Invoice,
  normaliseInvoice,
  TOTAL_TOLERANCE_PAISE,
  workings,
} from "../src/index.ts";
import { cleanInvoice, withLine } from "./helpers.ts";

/** The working is only an explanation, so it must never disagree with the check beside it. */
function expectAgreement(invoice: Invoice) {
  const findings = checkInvoice(invoice);
  for (const { code, expected, printed } of workings(invoice)) {
    const severity = findings.find((finding) => finding.code === code)?.severity;
    const own =
      expected === null || printed === null
        ? "unchecked"
        : Math.abs(expected - printed) > TOTAL_TOLERANCE_PAISE
          ? "error"
          : undefined;
    expect(own, code).toBe(severity);
  }
}

it("agrees with the checks on every saved read", () => {
  for (const read of Object.values(run.reads.v2)) {
    expectAgreement(normaliseInvoice(read.data).invoice);
  }
});

it("agrees with the checks when values are missing, zero or wrong", () => {
  const cases: Partial<Invoice>[] = [
    { taxable_value: null },
    { grand_total: null },
    { grand_total: 1 },
    { taxable_value: 1 },
    { cgst: null },
    { cgst: null, sgst: null },
    { cgst: null, sgst: null, igst: null },
    { round_off: 0.4 },
    { round_off: -500 },
  ];
  for (const change of cases) expectAgreement(cleanInvoice(change));
  expectAgreement(withLine({ amount: null }));
  expectAgreement(withLine({ gst_percent: null }));
  expectAgreement(withLine({ gst_percent: 0 }));
});

it("shows the sum and marks what was not read", () => {
  const { invoice } = normaliseInvoice(run.reads.v2["03_mixed_rates"].data);
  expect(workings(invoice).map(({ terms }) => terms)).toEqual([
    "₹28,800.00 + ₹7,250.00",
    "5% of ₹28,800.00 + 18% of ₹7,250.00",
    "₹36,050.00 + IGST ₹2,745.00",
  ]);
  const [lines] = workings({
    ...invoice,
    line_items: invoice.line_items.map((line) => ({ ...line, amount: null })),
  });
  expect(lines).toMatchObject({ terms: "? + ?", expected: null });
});
