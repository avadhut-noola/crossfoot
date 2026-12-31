import type { SheetData } from "write-excel-file/browser";
import type { Source } from "./doc.ts";
import {
  CONFIRM_FIELDS,
  type ConfirmField,
  changes,
  fieldLabel,
  type HeaderField,
  LABELS,
  LINE_LABELS,
  type LineField,
  type Result,
  type Review,
} from "./review.ts";

export const canExport = (review: Review) =>
  CONFIRM_FIELDS.every((field) => review.confirmed.includes(field));

export function toJson(review: Review, result: Result, readBy: Source, exportedAt: Date) {
  return {
    invoice: result.invoice,
    review: {
      confirmed_by_person: review.confirmed,
      changes: changes(review),
      open_findings: result.issues,
    },
    source: readBy,
    exported_at: exportedAt.toISOString(),
  };
}

const heading = (...titles: string[]) =>
  titles.map((value) => ({ value, fontWeight: "bold" as const }));

/** Text is written as plain cells, never formulas, so invoice text cannot run in Excel. */
export function toSheets(
  review: Review,
  result: Result,
  readBy: Source,
): { sheet: string; data: SheetData; columns: { width: number }[] }[] {
  const { invoice, issues } = result;
  const headerFields = Object.keys(LABELS) as HeaderField[];
  const lineFields = Object.keys(LINE_LABELS) as LineField[];
  return [
    {
      sheet: "Invoice",
      columns: [{ width: 20 }, { width: 34 }, { width: 34 }, { width: 22 }],
      data: [
        heading("Field", "Value", "As read by the model", "Confirmed by a person"),
        ...headerFields.map((field) => [
          LABELS[field],
          invoice[field],
          review.original.header[field] || null,
          review.confirmed.includes(field as ConfirmField) ? "Yes" : null,
        ]),
        [],
        ["Read by", `${readBy.model} (${readBy.model_id})`],
      ],
    },
    {
      sheet: "Line items",
      columns: [{ width: 34 }, ...lineFields.slice(1).map(() => ({ width: 14 }))],
      data: [
        heading(...lineFields.map((field) => LINE_LABELS[field])),
        ...invoice.line_items.map((line) => lineFields.map((field) => line[field])),
      ],
    },
    {
      sheet: "Review",
      columns: [{ width: 14 }, { width: 24 }, { width: 80 }],
      data: [
        heading("Type", "Field", "Detail"),
        ...issues.map((issue) => [issue.severity, fieldLabel(issue.field), issue.message]),
        ...changes(review).map(({ field, original, final }) => [
          "changed",
          field.includes("removed") ? "Line removed" : fieldLabel(field),
          `${original ?? "(blank)"} → ${final ?? "(blank)"}`,
        ]),
      ],
    },
  ];
}

export const fileName = (result: Result, extension: string) =>
  `crossfoot-${(result.invoice.invoice_number ?? "invoice").replace(/[^A-Za-z0-9-]+/g, "-")}.${extension}`;

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Both return the name of the file they saved. */
export function downloadJson(review: Review, result: Result, readBy: Source) {
  const text = JSON.stringify(toJson(review, result, readBy, new Date()), null, 2);
  const name = fileName(result, "json");
  download(new Blob([text], { type: "application/json" }), name);
  return name;
}

export async function downloadExcel(review: Review, result: Result, readBy: Source) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const blob = await writeExcelFile(toSheets(review, result, readBy)).toBlob();
  const name = fileName(result, "xlsx");
  download(blob, name);
  return name;
}
