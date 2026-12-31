import type { SeenInvoice } from "@crossfoot/gst-checks";
import { type Dispatch, useRef, useState } from "react";
import { canExport, downloadExcel, downloadJson } from "./export.ts";
import {
  type Action,
  CONFIRM_FIELDS,
  type ConfirmField,
  evaluate,
  fieldLabel,
  type HeaderField,
  type Issue,
  LABELS,
  LINE_LABELS,
  type LineField,
  type Review,
} from "./review.ts";
import { type Sample, source } from "./samples.ts";

const DETAILS: HeaderField[] = [
  "supplier_name",
  "supplier_gstin",
  "buyer_gstin",
  "invoice_number",
  "invoice_date",
  "place_of_supply",
];
const TOTALS: HeaderField[] = ["taxable_value", "cgst", "sgst", "igst", "round_off", "grand_total"];
const LINE_FIELDS = Object.keys(LINE_LABELS) as LineField[];

const CHECKS: [label: string, codes: Issue["code"][]][] = [
  ["Quantity × rate gives each amount", ["line_amount"]],
  ["Lines add up to the taxable value", ["taxable_total"]],
  ["Tax matches the GST rates", ["tax_total"]],
  ["CGST equals SGST, with no IGST mixed in", ["cgst_sgst_unequal", "tax_types_mixed"]],
  ["Taxable value plus tax gives the total", ["grand_total"]],
  ["Tax type fits the states", ["tax_type_place"]],
];

const readDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "long",
  timeZone: "Asia/Kolkata",
}).format(new Date(source.read_at));

const isConfirmField = (field: HeaderField): field is ConfirmField =>
  (CONFIRM_FIELDS as readonly string[]).includes(field);

const worst = (issues: Issue[]) =>
  (["error", "warning", "unchecked"] as const).find((level) =>
    issues.some(({ severity }) => severity === level),
  );

const inputId = (field: string) => `field-${field.replaceAll(".", "-")}`;

function focusField(field: string) {
  const input = document.getElementById(inputId(field));
  input?.scrollIntoView({ block: "center" });
  input?.focus({ preventScroll: true });
}

function Messages({ id, issues }: { id: string; issues: Issue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="messages" id={id}>
      {issues.map((issue) => (
        <li key={issue.code} className={issue.severity}>
          {issue.message}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  sample: Sample;
  review: Review;
  seen: SeenInvoice[];
  dispatch: Dispatch<Action>;
  onExport: () => void;
}

export function ReviewScreen({ sample, review, seen, dispatch, onExport }: Props) {
  const [zoomed, setZoomed] = useState(false);
  const [exportError, setExportError] = useState(false);
  const lastVisited = useRef(-1);
  const { original, values, confirmed } = review;
  const result = evaluate(values, seen);
  const flagged = result.issues.filter(({ severity }) => severity !== "unchecked");
  const ready = canExport(review);
  const issuesFor = (field: string) => result.issues.filter((issue) => issue.field === field);

  const runExport = async (save: typeof downloadExcel | typeof downloadJson) => {
    try {
      await save(review, result, source);
      setExportError(false);
      onExport();
    } catch {
      setExportError(true);
    }
  };

  const headerField = (field: HeaderField) => {
    const id = inputId(field);
    const issues = issuesFor(field);
    const changed = values.header[field] !== original.header[field];
    return (
      <div className={`field ${worst(issues) ?? ""}`} key={field}>
        <label htmlFor={id}>{LABELS[field]}</label>
        <input
          id={id}
          value={values.header[field]}
          placeholder="Not read"
          autoComplete="off"
          spellCheck={false}
          className={TOTALS.includes(field) ? "number" : ""}
          aria-invalid={worst(issues) === "error"}
          aria-describedby={issues.length ? `${id}-messages` : undefined}
          onChange={(event) => dispatch({ type: "header", field, value: event.target.value })}
        />
        <Messages id={`${id}-messages`} issues={issues} />
        {changed && (
          <p className="changed">
            Patram read: {original.header[field] || "nothing"}
            <button
              type="button"
              className="link"
              onClick={() => dispatch({ type: "header", field, value: original.header[field] })}
            >
              Undo
            </button>
          </p>
        )}
        {isConfirmField(field) && (
          <label className="confirm">
            <input
              type="checkbox"
              checked={confirmed.includes(field)}
              onChange={(event) => dispatch({ type: "confirm", field, on: event.target.checked })}
            />
            {values.header[field].trim()
              ? `${LABELS[field]} matches the invoice`
              : `${LABELS[field]} is missing or unreadable on the invoice`}
          </label>
        )}
      </div>
    );
  };

  return (
    <div className="review">
      <div className="paper">
        <div className="paper-bar">
          <a href="#/">All samples</a>
          <button type="button" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)}>
            {zoomed ? "Fit to width" : "Zoom in"}
          </button>
        </div>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: lets keyboard users scroll the image */}
        <section className="paper-scroll" tabIndex={0} aria-label="Invoice image">
          <img
            src={sample.image}
            alt={`Sample invoice: ${sample.title}`}
            className={zoomed ? "zoomed" : ""}
          />
        </section>
      </div>

      <div className="work">
        <h1>{sample.title}</h1>
        <p>{sample.note}</p>
        <p className="small">
          Read earlier by {source.model} on {readDate}, in {Math.round(sample.seconds)} seconds. The
          checks below run live.
        </p>

        <section className="checks" aria-labelledby="checks-title">
          <h2 id="checks-title" aria-live="polite">
            {flagged.length === 0
              ? "Nothing flagged"
              : `${flagged.length} ${flagged.length === 1 ? "thing" : "things"} to look at`}
          </h2>
          {flagged.length > 0 && (
            <ul className="findings">
              {flagged.map((issue) => (
                <li key={`${issue.field}-${issue.code}`} className={issue.severity}>
                  <button type="button" onClick={() => focusField(issue.field)}>
                    <strong>{fieldLabel(issue.field)}</strong>
                    <span>{issue.message}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ul className="ticks">
            {CHECKS.map(([label, codes]) => {
              const state = worst(result.issues.filter(({ code }) => codes.includes(code)));
              const noLines = values.lines.length === 0 && codes.includes("line_amount");
              const status = noLines ? "unchecked" : (state ?? "pass");
              const words = {
                pass: "OK",
                error: "Wrong",
                warning: "Look",
                unchecked: "Not checked",
              };
              return (
                <li key={label} className={status}>
                  <span className="mark">{words[status]}</span>
                  {label}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="details-title">
          <h2 id="details-title">Invoice details</h2>
          <div className="fields">{DETAILS.map(headerField)}</div>
        </section>

        <section aria-labelledby="lines-title">
          <h2 id="lines-title">Line items</h2>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {LINE_FIELDS.map((field) => (
                    <th key={field} className={field} scope="col">
                      {LINE_LABELS[field]}
                    </th>
                  ))}
                  <th scope="col" className="remove-column">
                    <span className="visually-hidden">Remove</span>
                  </th>
                </tr>
              </thead>
              {values.lines.map((line, i) => {
                const issues = result.issues.filter(({ field }) =>
                  field.startsWith(`line_items.${i}.`),
                );
                const before = original.lines.find(({ id }) => id === line.id);
                const messagesId = `line-${i}-messages`;
                return (
                  <tbody key={line.id}>
                    <tr>
                      {LINE_FIELDS.map((field) => {
                        const path = `line_items.${i}.${field}`;
                        const state = worst(issuesFor(path));
                        const edited = line[field] !== (before?.[field] ?? "");
                        return (
                          <td key={field}>
                            <input
                              id={inputId(path)}
                              aria-label={fieldLabel(path)}
                              aria-invalid={state === "error"}
                              aria-describedby={state ? messagesId : undefined}
                              title={
                                edited ? `Patram read: ${before?.[field] || "nothing"}` : undefined
                              }
                              className={`${field} ${state ?? ""} ${edited ? "edited" : ""}`}
                              value={line[field]}
                              placeholder="Not read"
                              autoComplete="off"
                              onChange={(event) =>
                                dispatch({
                                  type: "line",
                                  id: line.id,
                                  field,
                                  value: event.target.value,
                                })
                              }
                            />
                          </td>
                        );
                      })}
                      <td>
                        <button
                          type="button"
                          className="remove"
                          aria-label={`Remove line ${i + 1}`}
                          onClick={() => dispatch({ type: "remove-line", id: line.id })}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                    {issues.length > 0 && (
                      <tr>
                        <td colSpan={7}>
                          <Messages id={messagesId} issues={issues} />
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
            </table>
          </div>
          <Messages id="lines-messages" issues={issuesFor("line_items")} />
          <button
            type="button"
            id={inputId("line_items")}
            onClick={() => dispatch({ type: "add-line" })}
          >
            Add a line
          </button>
        </section>

        <section aria-labelledby="totals-title">
          <h2 id="totals-title">Tax and totals (₹)</h2>
          <div className="fields">{TOTALS.map(headerField)}</div>
        </section>
        {review.values !== original && (
          <p className="restart">
            <button type="button" onClick={() => dispatch({ type: "reset" })}>
              Undo all my changes
            </button>
          </p>
        )}
      </div>

      <section className="export" aria-label="Export">
        <p id="export-status" role="status">
          {exportError
            ? "The file could not be created. Please try again."
            : ready
              ? flagged.length > 0
                ? `Ready. ${flagged.length} open ${flagged.length === 1 ? "finding goes" : "findings go"} into the file.`
                : "Ready to export."
              : `${confirmed.length} of ${CONFIRM_FIELDS.length} key fields confirmed`}
        </p>
        <div>
          {!ready && (
            <button
              type="button"
              className="link"
              onClick={() => {
                // Steps on from the last field visited, so repeated clicks reach each one in turn.
                for (let step = 1; step <= CONFIRM_FIELDS.length; step++) {
                  const index = (lastVisited.current + step) % CONFIRM_FIELDS.length;
                  const field = CONFIRM_FIELDS[index];
                  if (field && !confirmed.includes(field)) {
                    lastVisited.current = index;
                    focusField(field);
                    return;
                  }
                }
              }}
            >
              Next to confirm
            </button>
          )}
          <button type="button" disabled={!ready} onClick={() => runExport(downloadJson)}>
            JSON
          </button>
          <button
            type="button"
            className="primary"
            disabled={!ready}
            aria-describedby="export-status"
            onClick={() => runExport(downloadExcel)}
          >
            Export to Excel
          </button>
        </div>
      </section>
    </div>
  );
}
