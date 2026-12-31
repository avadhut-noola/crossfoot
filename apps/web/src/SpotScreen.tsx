import { ArrowLeft, ArrowRight, Eye, RotateCcw } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { fieldLabel, LABELS } from "./review.ts";
import { makeRound, rupees } from "./spot.ts";
import { Button, ButtonLink, Panel, StatusText } from "./ui.tsx";

export function SpotScreen() {
  const [puzzles, setPuzzles] = useState(() => makeRound());
  const [at, setAt] = useState(0);
  const [tried, setTried] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<"found" | "shown" | null>(null);
  const [firstTime, setFirstTime] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const puzzle = puzzles[at];

  const go = (next: number) => {
    setAt(next);
    setTried([]);
    setOutcome(null);
    window.scrollTo(0, 0);
    // The button that was pressed is gone, so start again from the top.
    setTimeout(() => title.current?.focus());
  };

  if (!puzzle) {
    return (
      <Panel title="Round finished">
        <p role="status">
          You found {firstTime} of {puzzles.length} on the first try. Crossfoot runs all of these
          checks on every invoice, each time you change a value.
        </p>
        <div className="actions">
          <Button
            look="primary"
            icon={RotateCcw}
            onClick={() => {
              setPuzzles(makeRound());
              setFirstTime(0);
              go(0);
            }}
          >
            Play another round
          </Button>
          <ButtonLink href="#/">Check a sample invoice</ButtonLink>
        </div>
      </Panel>
    );
  }

  const { invoice, answers, explanation } = puzzle;
  const last = tried.at(-1);
  const choose = (field: string) => {
    if (outcome) return;
    setTried([...tried, field]);
    if (!answers.includes(field)) return;
    setOutcome("found");
    if (tried.length === 0) setFirstTime(firstTime + 1);
  };

  const value = (field: string, text: string, label?: string): ReactNode => {
    const answer = outcome !== null && answers.includes(field);
    const wrong = tried.includes(field) && !answers.includes(field);
    return (
      <button
        type="button"
        key={field}
        className={`printed ${answer ? "answer" : ""} ${wrong ? "fine" : ""}`}
        // A name that differs from the words on screen breaks voice control.
        aria-label={label ? undefined : `${fieldLabel(field)}: ${text}`}
        aria-disabled={outcome !== null}
        onClick={() => choose(field)}
      >
        {label && <span>{label}</span>}
        <span>{text}</span>
      </button>
    );
  };
  const total = (field: "taxable_value" | "cgst" | "sgst" | "igst" | "grand_total") =>
    invoice[field] !== null && value(field, rupees(invoice[field]), LABELS[field]);

  return (
    <div className="spot">
      <ButtonLink look="quiet" icon={ArrowLeft} href="#/">
        All samples
      </ButtonLink>
      <h1 ref={title} tabIndex={-1}>
        Spot the mistake
      </h1>
      <p>
        Invoice {at + 1} of {puzzles.length}. One thing on it is wrong. Press the value you think it
        is.
      </p>

      <section className="slip" aria-label="Invoice with a mistake">
        <div className="slip-head">
          <strong>{invoice.supplier_name}</strong>
          {value("supplier_gstin", invoice.supplier_gstin ?? "", "Supplier GSTIN")}
          {value("buyer_gstin", invoice.buyer_gstin ?? "", "Buyer GSTIN")}
          {value("place_of_supply", invoice.place_of_supply ?? "", "Place of supply")}
        </div>
        <div className="slip-line slip-titles" aria-hidden="true">
          <span>Quantity</span>
          <span>Rate</span>
          <span>GST</span>
          <span>Amount</span>
        </div>
        {invoice.line_items.map((line, i) => (
          <div className="slip-line" key={line.description}>
            <strong>{line.description}</strong>
            {value(`line_items.${i}.quantity`, String(line.quantity))}
            {value(`line_items.${i}.rate`, rupees(line.rate))}
            {value(`line_items.${i}.gst_percent`, `${line.gst_percent}%`)}
            {value(`line_items.${i}.amount`, rupees(line.amount))}
          </div>
        ))}
        <div className="slip-totals">
          {total("taxable_value")}
          {total("cgst")}
          {total("sgst")}
          {total("igst")}
          {total("grand_total")}
        </div>
      </section>

      <div className="verdict">
        <div role="status">
          {outcome ? (
            <StatusText status={outcome === "found" ? "pass" : "unchecked"}>
              <strong>{outcome === "found" ? "You found it." : "Here it is."}</strong> {explanation}
            </StatusText>
          ) : (
            last && (
              // A new key makes a repeated message count as a change.
              <StatusText status="unchecked" key={tried.length}>
                {fieldLabel(last)} is fine. Look again.
              </StatusText>
            )
          )}
        </div>
        {outcome ? (
          <Button look="primary" icon={ArrowRight} onClick={() => go(at + 1)}>
            {at + 1 < puzzles.length ? "Next invoice" : "See how you did"}
          </Button>
        ) : (
          <Button icon={Eye} onClick={() => setOutcome("shown")}>
            Show me
          </Button>
        )}
      </div>
    </div>
  );
}
