import { formatRupees, type Working, workings } from "@crossfoot/gst-checks";
import { type Result, worst } from "./review.ts";
import { StatusText } from "./ui.tsx";

export const SUMS: Record<Working["code"], string> = {
  taxable_total: "Line items",
  tax_total: "Tax",
  grand_total: "Grand total",
};

/** The sums behind the totals, worked out again on every change. */
export function Sums({ result, only }: { result: Result; only?: Working["code"] }) {
  const shown = workings(result.invoice).filter(({ code }) => !only || code === only);
  return (
    <ul className="sums" aria-label="How the totals add up">
      {shown.map(({ code, terms, expected, printed }) => {
        const status = worst(result.issues.filter((issue) => issue.code === code)) ?? "pass";
        const gap = (printed ?? 0) - (expected ?? 0);
        return (
          <li key={code}>
            {!only && <strong>{SUMS[code]}</strong>}
            <span>
              {terms} = <b>{expected === null ? "?" : formatRupees(expected)}</b>
            </span>
            <StatusText status={status}>
              {status === "pass"
                ? "Matches"
                : status === "error"
                  ? `${formatRupees(printed ?? 0)} is ${formatRupees(Math.abs(gap))} too ${gap > 0 ? "much" : "little"}`
                  : "A value is missing"}
            </StatusText>
          </li>
        );
      })}
    </ul>
  );
}
