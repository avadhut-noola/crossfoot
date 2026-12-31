import type { HeaderField, LineField } from "./review.ts";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a value is printed. The box is drawn on the page, then moved the way the scan moved it. */
export interface Place {
  image: { width: number; height: number };
  box: Box;
  transform: string;
  /** The upright area of the image around the box, for a close-up. */
  around: Box;
}

const PAGE = { width: 1240, height: 1754 };

interface Layout {
  lines: number;
  taxes: HeaderField[];
  /** For a page that was tilted and resized when it was scanned. */
  scan?: { width: number; height: number; scale: number; degrees: number };
}

const LOCAL: HeaderField[] = ["cgst", "sgst"];
/** The samples were drawn from one template, so these few facts place every value. */
const LAYOUTS: Record<string, Layout> = {
  "01_clean_intra": { lines: 3, taxes: LOCAL },
  "02_clean_inter": { lines: 2, taxes: ["igst"] },
  "03_mixed_rates": { lines: 2, taxes: ["igst"] },
  "04_missing_gstin": { lines: 2, taxes: LOCAL },
  "05_wrong_total": { lines: 3, taxes: LOCAL },
  "06_wrong_tax_type": { lines: 2, taxes: LOCAL },
  "07_bad_gstin_check": { lines: 2, taxes: ["igst"] },
  "08_scan_skewed": {
    lines: 3,
    taxes: LOCAL,
    scan: { width: 1320, height: 1810, scale: 1, degrees: -2.6 },
  },
  "09_blurry_photo": {
    lines: 2,
    taxes: ["igst"],
    scan: { width: 748, height: 1010, scale: 0.55, degrees: 4 },
  },
  "10_smudged_number": { lines: 2, taxes: ["igst"] },
};

const box = (x: number, y: number, right: number, bottom: number): Box => ({
  x,
  y,
  width: right - x,
  height: bottom - y,
});

const DETAILS: Partial<Record<HeaderField, Box>> = {
  supplier_name: box(70, 68, 685, 122),
  supplier_gstin: box(70, 152, 400, 188),
  invoice_number: box(70, 222, 420, 280),
  invoice_date: box(950, 230, 1170, 270),
  buyer_gstin: box(70, 393, 395, 426),
  place_of_supply: box(70, 426, 455, 460),
};

const COLUMNS: Record<LineField, [left: number, right: number]> = {
  description: [82, 440],
  hsn: [508, 580],
  quantity: [640, 710],
  rate: [760, 860],
  gst_percent: [915, 970],
  amount: [1030, 1158],
};

function boxFor(field: string, { lines, taxes }: Layout): Box | null {
  const [name, index, column] = field.split(".");
  if (name === "line_items") {
    const range = COLUMNS[column as LineField];
    if (!range || Number(index) >= lines) return null;
    const top = 552 + 54 * Number(index);
    return box(range[0], top, range[1], top + 40);
  }
  const row = ["taxable_value", ...taxes, "grand_total"].indexOf(field);
  if (row === -1) return DETAILS[field as HeaderField] ?? null;
  const top = 575 + 54 * lines + 44 * row;
  return box(690, top, 1190, top + 42);
}

/** Null when the value is not printed, or when the invoice is an upload with an unknown layout. */
export function placeOf(docId: string, field: string): Place | null {
  const layout = LAYOUTS[docId];
  const found = layout && boxFor(field, layout);
  if (!found) return null;
  const { width, height, scale, degrees } = layout.scan ?? { ...PAGE, scale: 1, degrees: 0 };
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
  // The page is turned around its centre, which lands on the centre of the scan.
  const e = width / 2 - cos * (PAGE.width / 2) + sin * (PAGE.height / 2);
  const f = height / 2 - sin * (PAGE.width / 2) - cos * (PAGE.height / 2);
  const right = found.x + found.width;
  const bottom = found.y + found.height;
  const corners = [
    [found.x, found.y],
    [right, found.y],
    [found.x, bottom],
    [right, bottom],
  ].map(([x = 0, y = 0]) => [cos * x - sin * y + e, sin * x + cos * y + f] as const);
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return {
    image: { width, height },
    box: found,
    transform: `matrix(${[cos, sin, -sin, cos, e, f].map((n) => n.toFixed(4)).join(" ")})`,
    around: box(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)),
  };
}
