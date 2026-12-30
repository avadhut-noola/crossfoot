import { describe, expect, it } from "vitest";
import answerKey from "../../../eval/answer_key.json" with { type: "json" };
import patramResults from "../../../eval/patram_results.json" with { type: "json" };
import reference from "../../../eval/reference_flags.json" with { type: "json" };
import { checkInvoice, type Finding, normaliseInvoice } from "../src/index.ts";

/** Writes a finding the way the frozen Python checks do. */
function asPython(finding: Finding): string {
  const line = Number(finding.field.split(".")[1]) + 1;
  switch (finding.code) {
    case "missing":
      return `${finding.field}: missing`;
    case "gstin_invalid":
      return `${finding.field}: invalid`;
    case "line_amount":
      return `line ${line}: qty x rate != amount`;
    case "taxable_total":
      return "taxable_value: != sum of lines";
    case "tax_total":
      return "tax: != sum of line tax";
    case "grand_total":
      return "grand_total: != taxable + tax";
    case "tax_type_place":
      return finding.field === "igst"
        ? "tax type: IGST on intra-state"
        : "tax type: CGST/SGST on inter-state";
    default:
      return `only in TypeScript: ${finding.code}`;
  }
}

const flags = (raw: unknown) =>
  checkInvoice(normaliseInvoice(raw).invoice)
    .filter((finding) => finding.severity !== "unchecked")
    .map(asPython)
    .sort();

describe("matches the Python checks", () => {
  it("covers all 10 invoices and all 9 Patram reads", () => {
    expect(Object.keys(answerKey).sort()).toEqual(Object.keys(reference.answer_key).sort());
    expect(Object.keys(patramResults).sort()).toEqual(Object.keys(reference.patram_results).sort());
    expect([Object.keys(answerKey).length, Object.keys(patramResults).length]).toEqual([10, 9]);
  });
  it.each(Object.entries(reference.answer_key))("answer key %s", (name, expected) => {
    const { expected_fields } = answerKey[name as keyof typeof answerKey];
    expect(flags(expected_fields)).toEqual([...expected].sort());
  });
  it.each(Object.entries(reference.patram_results))("Patram read %s", (name, expected) => {
    expect(flags(patramResults[name as keyof typeof patramResults])).toEqual([...expected].sort());
  });
});
