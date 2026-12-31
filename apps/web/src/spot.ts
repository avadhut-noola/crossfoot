import {
  checkInvoice,
  type FindingCode,
  formatRupees,
  type Invoice,
  type LineItem,
} from "@crossfoot/gst-checks";

export interface Puzzle {
  invoice: Invoice;
  code: FindingCode;
  /** Fields that count as finding the mistake. */
  answers: string[];
  explanation: string;
}

const SUPPLIERS = [
  { name: "Testwala Components (Fictional)", gstin: "27ZZZCT0001A1ZL", state: "Maharashtra" },
  { name: "Dummy Circuits (Fictional)", gstin: "29ZZZCK0003C1ZK", state: "Karnataka" },
  { name: "Namuna Textiles (Fictional)", gstin: "24ZZZCG0004D1ZV", state: "Gujarat" },
];
const BUYER_GSTIN = "27ZZZCB0002B1Z0";

const GOODS: Pick<LineItem, "description" | "hsn" | "gst_percent">[] = [
  { description: "Steel bracket", hsn: "7326", gst_percent: 18 },
  { description: "Hex bolt (box)", hsn: "7318", gst_percent: 18 },
  { description: "Relay module", hsn: "8536", gst_percent: 18 },
  { description: "Cotton fabric (metre)", hsn: "5208", gst_percent: 5 },
  { description: "Packing tape (roll)", hsn: "3919", gst_percent: 18 },
];
// Round numbers, so that the sums can be done in your head.
const QUANTITIES = [10, 20, 50, 100];
const RATES = [20, 30, 40, 50, 80, 120];

type Random = () => number;
const pick = <T>(random: Random, from: readonly T[]): T =>
  from[Math.floor(random() * from.length)] as T;

function shuffle<T>(random: Random, items: readonly T[]): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j] as T, list[i] as T];
  }
  return list;
}

const round = (value: number) => Math.round(value * 100) / 100;

function correctInvoice(random: Random, supplier: (typeof SUPPLIERS)[number]): Invoice {
  const line_items = shuffle(random, GOODS)
    .slice(0, 3)
    .map((goods) => {
      const [quantity, rate] = [pick(random, QUANTITIES), pick(random, RATES)];
      return { ...goods, quantity, rate, amount: quantity * rate };
    });
  const taxable = line_items.reduce((sum, { amount }) => sum + amount, 0);
  const tax = round(
    line_items.reduce(
      (sum, { amount, gst_percent }) => sum + (amount * (gst_percent ?? 0)) / 100,
      0,
    ),
  );
  const local = supplier.state === "Maharashtra";
  return {
    supplier_name: supplier.name,
    supplier_gstin: supplier.gstin,
    buyer_gstin: BUYER_GSTIN,
    invoice_number: `SM/${100 + Math.floor(random() * 900)}`,
    invoice_date: "2026-12-10",
    place_of_supply: "Maharashtra (27)",
    line_items,
    taxable_value: taxable,
    cgst: local ? round(tax / 2) : null,
    sgst: local ? round(tax / 2) : null,
    igst: local ? null : tax,
    round_off: null,
    grand_total: taxable + tax,
  };
}

type Plant = (invoice: Invoice, random: Random) => { invoice: Invoice; answers: string[] };
const add = (value: number | null, extra: number) => round((value ?? 0) + extra);
const isLocal = ({ igst }: Invoice) => igst === null;

/** Each changes just enough to break one rule and no other. */
const MISTAKES: Partial<Record<FindingCode, Plant>> = {
  line_amount: (invoice, random) => {
    const at = Math.floor(random() * invoice.line_items.length);
    return {
      invoice: {
        ...invoice,
        line_items: invoice.line_items.map((line, i) =>
          i === at ? { ...line, quantity: add(line.quantity, 10) } : line,
        ),
      },
      answers: ["quantity", "rate", "amount"].map((field) => `line_items.${at}.${field}`),
    };
  },
  taxable_total: (invoice) => ({
    invoice: {
      ...invoice,
      taxable_value: add(invoice.taxable_value, 1000),
      grand_total: add(invoice.grand_total, 1000),
    },
    answers: ["taxable_value"],
  }),
  tax_total: (invoice) => ({
    invoice: {
      ...invoice,
      ...(isLocal(invoice)
        ? { cgst: add(invoice.cgst, 200), sgst: add(invoice.sgst, 200) }
        : { igst: add(invoice.igst, 400) }),
      grand_total: add(invoice.grand_total, 400),
    },
    answers: ["cgst", "sgst", "igst"],
  }),
  cgst_sgst_unequal: (invoice) => ({
    invoice: { ...invoice, cgst: add(invoice.cgst, 50), sgst: add(invoice.sgst, -50) },
    answers: ["cgst", "sgst"],
  }),
  grand_total: (invoice) => ({
    invoice: { ...invoice, grand_total: add(invoice.grand_total, 900) },
    answers: ["grand_total"],
  }),
  tax_type_place: (invoice) => ({
    invoice: isLocal(invoice)
      ? { ...invoice, cgst: null, sgst: null, igst: add(invoice.cgst, invoice.sgst ?? 0) }
      : {
          ...invoice,
          cgst: round((invoice.igst ?? 0) / 2),
          sgst: round((invoice.igst ?? 0) / 2),
          igst: null,
        },
    answers: ["cgst", "sgst", "igst", "place_of_supply"],
  }),
};
export const MISTAKE_CODES = Object.keys(MISTAKES) as FindingCode[];
export const ROUND_LENGTH = 5;

export function makePuzzle(code: FindingCode, random: Random): Puzzle {
  const plant = MISTAKES[code];
  if (!plant) throw new Error(`No mistake for ${code}`);
  // Only an invoice within one state has CGST and SGST to compare.
  const suppliers = code === "cgst_sgst_unequal" ? SUPPLIERS.slice(0, 1) : SUPPLIERS;
  const { invoice, answers } = plant(correctInvoice(random, pick(random, suppliers)), random);
  // The app's own checks explain the mistake, so the game can never teach a different rule.
  const finding = checkInvoice(invoice).find((item) => item.code === code);
  if (!finding) throw new Error(`The checks did not find ${code}`);
  return { invoice, code, answers, explanation: finding.message };
}

export const makeRound = (random: Random = Math.random): Puzzle[] =>
  shuffle(random, MISTAKE_CODES)
    .slice(0, ROUND_LENGTH)
    .map((code) => makePuzzle(code, random));

export const rupees = (value: number | null) =>
  value === null ? "" : formatRupees(Math.round(value * 100));
