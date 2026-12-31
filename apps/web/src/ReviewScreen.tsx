import type { SeenInvoice } from "@crossfoot/gst-checks";
import {
  ArrowLeft,
  FileBraces,
  FileSpreadsheet,
  Plus,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { type Dispatch, useState } from "react";
import type { Doc } from "./doc.ts";
import { canExport, downloadExcel, downloadJson } from "./export.ts";
import {
  type Action,
  CONFIRM_FIELDS,
  type ConfirmField,
  changes,
  evaluate,
  fieldLabel,
  type HeaderField,
  type Issue,
  LABELS,
  LINE_LABELS,
  type LineField,
  type Review,
  type Values,
  worst,
} from "./review.ts";
import { Button, ButtonLink, Checkbox, StatusText } from "./ui.tsx";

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

const isConfirmField = (field: HeaderField): field is ConfirmField =>
  (CONFIRM_FIELDS as readonly string[]).includes(field);

const inputId = (field: string) => `field-${field.replaceAll(".", "-")}`;
const confirmId = (field: string) => `confirm-${field}`;

function focusOn(id: string) {
  const element = document.getElementById(id);
  element?.scrollIntoView({ block: "center" });
  element?.focus({ preventScroll: true });
}

// A minus sign is missing from phone number pads, so round-off keeps the full keyboard.
const NUMBERS = new Set(["quantity", "rate", "gst_percent", "amount", ...TOTALS]);
const keyboard = (field: string) =>
  NUMBERS.has(field) && field !== "round_off" ? "decimal" : undefined;

function Messages({ id, issues }: { id: string; issues: Issue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="messages" id={id}>
      {issues.map((issue) => (
        <li key={issue.code}>
          <StatusText status={issue.severity}>{issue.message}</StatusText>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  doc: Doc;
  review: Review;
  seen: SeenInvoice[];
  dispatch: Dispatch<Action>;
  onExport: (values: Values) => void;
}

export function ReviewScreen({ doc, review, seen, dispatch, onExport }: Props) {
  const [zoomed, setZoomed] = useState(false);
  const [justRemoved, setJustRemoved] = useState(false);
  const [exportError, setExportError] = useState(false);
  /** Set once a person tries to export too early, to show what is missing. */
  const [asked, setAsked] = useState(false);
  const { original, values, confirmed } = review;
  const missing = CONFIRM_FIELDS.filter((field) => !confirmed.includes(field));
  const lastRemoved = review.removed.at(-1);
  const result = evaluate(values, seen);
  const flagged = result.issues.filter(({ severity }) => severity !== "unchecked");
  const ready = canExport(review);
  const issuesFor = (field: string) => result.issues.filter((issue) => issue.field === field);

  const runExport = async (save: typeof downloadExcel | typeof downloadJson) => {
    const [first] = missing;
    if (first) {
      setAsked(true);
      focusOn(confirmId(first));
      return;
    }
    try {
      await save(review, result, doc.source);
      setExportError(false);
      onExport(values);
    } catch {
      setExportError(true);
    }
  };

  const headerField = (field: HeaderField) => {
    const id = inputId(field);
    const issues = issuesFor(field);
    const changed = values.header[field] !== original.header[field];
    return (
      <div className="field" key={field}>
        <label htmlFor={id}>{LABELS[field]}</label>
        <input
          id={id}
          value={values.header[field]}
          placeholder="Not read"
          autoComplete="off"
          inputMode={keyboard(field)}
          spellCheck={false}
          className={`input ${worst(issues) ?? ""} ${TOTALS.includes(field) ? "number" : ""}`}
          aria-invalid={worst(issues) === "error"}
          aria-describedby={issues.length ? `${id}-messages` : undefined}
          onChange={(event) => dispatch({ type: "header", field, value: event.target.value })}
        />
        <Messages id={`${id}-messages`} issues={issues} />
        {changed && (
          <p className="changed">
            Read as: {original.header[field] || "nothing"}
            <Button
              look="quiet"
              icon={Undo2}
              onClick={() => dispatch({ type: "header", field, value: original.header[field] })}
            >
              Undo
            </Button>
          </p>
        )}
        {isConfirmField(field) && (
          <Checkbox
            id={confirmId(field)}
            aria-describedby={asked && !confirmed.includes(field) ? `${id}-hint` : undefined}
            checked={confirmed.includes(field)}
            onChange={(event) => dispatch({ type: "confirm", field, on: event.target.checked })}
          >
            {values.header[field].trim()
              ? `${LABELS[field]} matches the invoice`
              : `${LABELS[field]} is missing or unreadable on the invoice`}
          </Checkbox>
        )}
        {asked && isConfirmField(field) && !confirmed.includes(field) && (
          <div className="hint" id={`${id}-hint`}>
            <StatusText status="warning">
              Compare this with the invoice, then tick it to export.
            </StatusText>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="review">
      <div className="paper">
        <div className="paper-bar">
          <ButtonLink look="quiet" icon={ArrowLeft} href="#/">
            All samples
          </ButtonLink>
          <Button icon={zoomed ? ZoomOut : ZoomIn} onClick={() => setZoomed(!zoomed)}>
            {zoomed ? "Fit to width" : "Zoom in"}
          </Button>
        </div>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: lets keyboard users scroll the image */}
        <section className="paper-scroll" tabIndex={0} aria-label="Invoice image">
          <img src={doc.image} alt={`Invoice: ${doc.title}`} className={zoomed ? "zoomed" : ""} />
        </section>
      </div>

      <div className="work">
        <h1>{doc.title}</h1>
        <p>{doc.note}</p>
        <p className="small">{doc.readBy} The checks below run live.</p>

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
                  <button type="button" onClick={() => focusOn(inputId(issue.field))}>
                    <StatusText status={issue.severity}>{fieldLabel(issue.field)}</StatusText>
                    <span className="detail">{issue.message}</span>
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
                <li key={label}>
                  <StatusText status={status}>{words[status]}</StatusText>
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
          <div className="lines">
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
                          <td key={field} className={`cell-${field}`}>
                            <span className="cell-label" aria-hidden="true">
                              {LINE_LABELS[field]}
                            </span>
                            <input
                              id={inputId(path)}
                              aria-label={fieldLabel(path)}
                              aria-invalid={state === "error"}
                              aria-describedby={state ? messagesId : undefined}
                              title={
                                edited ? `Read as: ${before?.[field] || "nothing"}` : undefined
                              }
                              className={`input ${field} ${state ?? ""} ${edited ? "edited" : ""}`}
                              value={line[field]}
                              placeholder="Not read"
                              autoComplete="off"
                              inputMode={keyboard(field)}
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
                      <td className="cell-remove">
                        <Button
                          look="quiet"
                          icon={Trash2}
                          aria-label={`Remove line ${i + 1}`}
                          onClick={() => {
                            dispatch({ type: "remove-line", id: line.id });
                            setJustRemoved(true);
                          }}
                        />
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
          <div role="status">
            {lastRemoved && (
              <p className="undo">
                Removed {lastRemoved.line.description || "a blank line"}.
                <Button
                  look="quiet"
                  icon={Undo2}
                  // The bin that had the focus is gone, so carry on from here.
                  autoFocus={justRemoved}
                  key={lastRemoved.line.id}
                  onClick={() => {
                    dispatch({ type: "restore-line" });
                    setTimeout(() =>
                      focusOn(inputId(`line_items.${lastRemoved.index}.description`)),
                    );
                  }}
                >
                  Put it back
                </Button>
              </p>
            )}
          </div>
          <Button
            icon={Plus}
            id={inputId("line_items")}
            onClick={() => dispatch({ type: "add-line" })}
          >
            Add a line
          </Button>
        </section>

        <section aria-labelledby="totals-title">
          <h2 id="totals-title">Tax and totals (₹)</h2>
          <div className="fields">{TOTALS.map(headerField)}</div>
        </section>
        {changes(review).length > 0 ? (
          <p className="undo">
            <Button icon={Undo2} onClick={() => dispatch({ type: "reset" })}>
              Undo all my changes
            </Button>
          </p>
        ) : (
          review.beforeReset && (
            <p className="undo" role="status">
              Your changes and ticks were cleared.
              <Button icon={Undo2} onClick={() => dispatch({ type: "undo-reset" })}>
                Put them back
              </Button>
            </p>
          )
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
              : asked
                ? `Confirm ${missing.length} more to export`
                : `${confirmed.length} of ${CONFIRM_FIELDS.length} confirmed`}
        </p>
        <div>
          <Button icon={FileBraces} onClick={() => runExport(downloadJson)}>
            JSON
          </Button>
          <Button
            look="primary"
            icon={FileSpreadsheet}
            aria-describedby="export-status"
            onClick={() => runExport(downloadExcel)}
          >
            <span>
              <span className="wide">Export to </span>Excel
            </span>
          </Button>
        </div>
      </section>
    </div>
  );
}
