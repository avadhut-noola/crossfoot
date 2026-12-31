import {
  checkInvoice,
  type Finding,
  type Invoice,
  type LineItem,
  normaliseInvoice,
  type SeenInvoice,
} from "@crossfoot/gst-checks";

export type HeaderField = Exclude<keyof Invoice, "line_items">;
export type LineField = keyof LineItem;
export type Line = { id: string } & Record<LineField, string>;

/** Every value as text, exactly as shown in its input. Blank means not read. */
export interface Values {
  header: Record<HeaderField, string>;
  lines: Line[];
}

export interface Review {
  original: Values;
  values: Values;
  confirmed: ConfirmField[];
  /** Lines taken out, latest last, so that each can be put back where it was. */
  removed: { line: Line; index: number }[];
  /** The review as it was before a reset, until the next action. */
  beforeReset: Review | null;
}

export const LABELS: Record<HeaderField, string> = {
  supplier_name: "Supplier name",
  supplier_gstin: "Supplier GSTIN",
  buyer_gstin: "Buyer GSTIN",
  invoice_number: "Invoice number",
  invoice_date: "Invoice date",
  place_of_supply: "Place of supply",
  taxable_value: "Taxable value",
  cgst: "CGST",
  sgst: "SGST",
  igst: "IGST",
  round_off: "Round-off",
  grand_total: "Grand total",
};

export const LINE_LABELS: Record<LineField, string> = {
  description: "Description",
  hsn: "HSN",
  quantity: "Quantity",
  rate: "Rate",
  gst_percent: "GST %",
  amount: "Amount",
};

/** A person must confirm these before export, even when nothing is flagged. */
export const CONFIRM_FIELDS = [
  "supplier_gstin",
  "buyer_gstin",
  "invoice_number",
  "grand_total",
] as const;
export type ConfirmField = (typeof CONFIRM_FIELDS)[number];

const HEADER_FIELDS = Object.keys(LABELS) as HeaderField[];
const LINE_FIELDS = Object.keys(LINE_LABELS) as LineField[];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

const pick = <K extends string>(source: Record<string, unknown>, keys: K[]) =>
  Object.fromEntries(keys.map((key) => [key, asText(source[key])])) as Record<K, string>;

export function startReview(raw: unknown): Review {
  const source = isObject(raw) ? raw : {};
  const items = Array.isArray(source.line_items) ? source.line_items : [];
  const original: Values = {
    header: pick(source, HEADER_FIELDS),
    lines: items.map((item, i) => ({
      id: `read-${i}`,
      ...pick(isObject(item) ? item : {}, LINE_FIELDS),
    })),
  };
  return { original, values: original, confirmed: [], removed: [], beforeReset: null };
}

export type Action =
  | { type: "header"; field: HeaderField; value: string }
  | { type: "line"; id: string; field: LineField; value: string }
  | { type: "add-line" }
  | { type: "remove-line"; id: string }
  | { type: "restore-line" }
  | { type: "confirm"; field: ConfirmField; on: boolean }
  | { type: "reset" }
  | { type: "undo-reset" };

export function reduceReview(before: Review, action: Action): Review {
  if (action.type === "undo-reset") return before.beforeReset ?? before;
  const review: Review = { ...before, beforeReset: null };
  const { values } = review;
  const setLines = (lines: Line[]): Review => ({ ...review, values: { ...values, lines } });
  switch (action.type) {
    case "header":
      return {
        ...review,
        values: { ...values, header: { ...values.header, [action.field]: action.value } },
        // A confirmation covers the value the person saw, so changing it needs a new one.
        confirmed: review.confirmed.filter((field) => field !== action.field),
      };
    case "line":
      return setLines(
        values.lines.map((line) =>
          line.id === action.id ? { ...line, [action.field]: action.value } : line,
        ),
      );
    case "add-line": {
      const added = [...values.lines, ...review.removed.map(({ line }) => line)]
        .filter((line) => line.id.startsWith("added-"))
        .map((line) => Number(line.id.slice(6)));
      const id = `added-${Math.max(0, ...added) + 1}`;
      return setLines([...values.lines, { id, ...pick({}, LINE_FIELDS) }]);
    }
    case "remove-line": {
      const index = values.lines.findIndex(({ id }) => id === action.id);
      const line = values.lines[index];
      if (!line) return review;
      return {
        ...setLines(values.lines.filter(({ id }) => id !== action.id)),
        removed: [...review.removed, { line, index }],
      };
    }
    case "restore-line": {
      const last = review.removed.at(-1);
      if (!last) return review;
      const { line, index } = last;
      return {
        ...setLines([...values.lines.slice(0, index), line, ...values.lines.slice(index)]),
        removed: review.removed.slice(0, -1),
      };
    }
    case "confirm":
      return {
        ...review,
        confirmed: CONFIRM_FIELDS.filter((field) =>
          field === action.field ? action.on : review.confirmed.includes(field),
        ),
      };
    case "reset":
      return {
        original: review.original,
        values: review.original,
        confirmed: [],
        removed: [],
        beforeReset: before,
      };
  }
}

export interface Issue extends Omit<Finding, "code"> {
  code: Finding["code"] | "not_readable";
}

export interface Result {
  invoice: Invoice;
  issues: Issue[];
}

/** Runs edited values through the same clean-up and checks as the model's own output. */
export function evaluate(values: Values, seen: readonly SeenInvoice[] = []): Result {
  const { invoice, dropped } = normaliseInvoice({ ...values.header, line_items: values.lines });
  const unreadable: Issue[] = dropped.map(({ field, raw }) => ({
    code: "not_readable",
    severity: "error",
    field,
    message: `"${raw}" is not a number that can be read.`,
  }));
  const fields = new Set(dropped.map(({ field }) => field));
  const findings = checkInvoice(invoice, { seen }).filter(
    (finding) => !(finding.code === "missing" && fields.has(finding.field)),
  );
  return { invoice, issues: [...unreadable, ...findings] };
}

export interface Change {
  field: string;
  original: string | null;
  final: string | null;
}

/** Lists what the person changed, using the final line numbers. */
export function changes({ original, values }: Review): Change[] {
  const list: Change[] = [];
  const add = (field: string, before: string, after: string) => {
    if (before !== after) list.push({ field, original: before || null, final: after || null });
  };
  for (const field of HEADER_FIELDS) add(field, original.header[field], values.header[field]);
  values.lines.forEach((line, i) => {
    const before = original.lines.find(({ id }) => id === line.id);
    for (const field of LINE_FIELDS) {
      add(`line_items.${i}.${field}`, before?.[field] ?? "", line[field]);
    }
  });
  for (const line of original.lines) {
    if (!values.lines.some(({ id }) => id === line.id)) {
      const text = LINE_FIELDS.map((field) => line[field]).join(" | ");
      list.push({ field: "line_items (removed)", original: text, final: null });
    }
  }
  return list;
}

/** Turns `line_items.0.rate` into `Line 1, rate`. */
export function fieldLabel(field: string): string {
  const [name = "", index, key] = field.split(".");
  if (name in LABELS) return LABELS[name as HeaderField];
  if (index === undefined || key === undefined) return "Line items";
  return `Line ${Number(index) + 1}, ${LINE_LABELS[key as LineField].replace(/^[A-Z][a-z]/, (s) => s.toLowerCase())}`;
}

/** The most serious severity present, if any. */
export const worst = (issues: Issue[]) =>
  (["error", "warning", "unchecked"] as const).find((level) =>
    issues.some(({ severity }) => severity === level),
  );
