import run from "../../../eval/runs/2026-12-31-modal.json";

const images = import.meta.glob<string>("../../../eval/images/*.png", {
  eager: true,
  import: "default",
  query: "?url",
});

export interface Sample {
  id: string;
  title: string;
  note: string;
  image: string;
  /** Exactly what Patram returned. */
  raw: unknown;
  seconds: number;
}

const reads = run.reads.v2;
type SampleId = keyof typeof reads;

const TEXT: [SampleId, title: string, note: string][] = [
  ["01_clean_intra", "Correct, within one state", "CGST and SGST, with nothing wrong."],
  ["02_clean_inter", "Correct, between states", "IGST, with nothing wrong."],
  ["03_mixed_rates", "Mixed GST rates", "Lines taxed at different rates."],
  ["04_missing_gstin", "No supplier GSTIN", "The supplier's GSTIN is not printed."],
  ["05_wrong_total", "Wrong grand total", "The printed total does not add up."],
  ["06_wrong_tax_type", "Wrong type of tax", "CGST and SGST charged between two states."],
  ["07_bad_gstin_check", "Mistyped GSTIN", "One character of the supplier's GSTIN is wrong."],
  ["08_scan_skewed", "Crooked scan", "A tilted scan that Patram still reads correctly."],
  [
    "09_blurry_photo",
    "Blurry photo",
    "Patram invented some of these values instead of leaving them blank. This is why a person must check.",
  ],
  [
    "10_smudged_number",
    "Smudged invoice number",
    "Part of the number is hidden. Patram returned the visible part as if it were complete, and no rule can detect that.",
  ],
];

export const samples: Sample[] = TEXT.map(([id, title, note]) => ({
  id,
  title,
  note,
  image: images[`../../../eval/images/${id}.png`] ?? "",
  raw: reads[id].data,
  seconds: reads[id].seconds,
}));

export const source = {
  model: "Patram 1.5",
  model_id: run.model,
  revision: run.revision,
  prompt: "v2",
  read_at: run.started,
};
