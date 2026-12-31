import { type Working, workings } from "@crossfoot/gst-checks";
import { PenLine, Undo2 } from "lucide-react";
import { useState } from "react";
import { Marker } from "./Paper.tsx";
import { placeOf } from "./places.ts";
import { evaluate, startReview, worst } from "./review.ts";
import { SUMS, Sums } from "./Sums.tsx";
import { samples } from "./samples.ts";
import { Button, StatusText } from "./ui.tsx";

export const EXAMPLE_ID = "05_wrong_total";
const sample = samples.find(({ id }) => id === EXAMPLE_ID);
const read = startReview(sample?.raw).values;

/** The figures each sum is about. */
const FIGURES: Record<Working["code"], string[]> = {
  taxable_total: [...read.lines.map((_, i) => `line_items.${i}.amount`), "taxable_value"],
  tax_total: ["cgst", "sgst"],
  grand_total: ["grand_total"],
};
const CODES = Object.keys(FIGURES) as Working["code"][];

const rupees = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 });
const expected = workings(evaluate(read).invoice).find(({ code }) => code === "grand_total");
const rightTotal = rupees.format((expected?.expected ?? 0) / 100);

/** A real sample and the app's real checks, to try before opening anything. */
export function Example() {
  const [code, setCode] = useState<Working["code"]>("grand_total");
  const [corrected, setCorrected] = useState(false);
  const result = evaluate(
    corrected ? { ...read, header: { ...read.header, grand_total: rightTotal } } : read,
  );
  const places = FIGURES[code].flatMap((field) => placeOf(EXAMPLE_ID, field) ?? []);
  const statusOf = (item: Working["code"]) =>
    worst(result.issues.filter((issue) => issue.code === item)) ?? "pass";

  return (
    <section className="stage" aria-label="Try the checks">
      <svg viewBox="40 490 1170 470" role="img" aria-label="Part of a sample invoice">
        <image href={sample?.image} width="1240" height="1754" />
        {places.map((place) => (
          <Marker key={`${code} ${place.box.y}`} place={place} />
        ))}
        {corrected && (
          <g className="pen">
            <path d="M1030 893 L1156 888" />
            <text x="1150" y="946" textAnchor="end" fontSize="32">
              {rightTotal}
            </text>
          </g>
        )}
      </svg>
      <div className="try">
        <p className="small">Press a total to see how it is checked.</p>
        <div className="choices">
          {CODES.map((item) => (
            <Button key={item} aria-pressed={item === code} onClick={() => setCode(item)}>
              <StatusText status={statusOf(item)}>{SUMS[item]}</StatusText>
            </Button>
          ))}
        </div>
        <div aria-live="polite">
          <Sums result={result} only={code} />
        </div>
        <Button
          look="quiet"
          icon={corrected ? Undo2 : PenLine}
          onClick={() => {
            setCorrected(!corrected);
            setCode("grand_total");
          }}
        >
          {corrected ? "Put it back" : `What if the total said ₹${rightTotal}?`}
        </Button>
      </div>
    </section>
  );
}
