"""Scores a saved run against the answer key. Usage: python score_run.py runs/<file>.json"""

import json
import re
import sys
from datetime import date
from pathlib import Path

EVAL = Path(__file__).parent
FIELDS = (
    "supplier_name supplier_gstin buyer_gstin invoice_number invoice_date "
    "taxable_value cgst sgst igst grand_total"
).split()
LINE_FIELDS = "description hsn quantity rate gst_percent amount".split()
# Printed on all 10 invoices; the answer key predates these fields.
EXTRA = {"place_of_supply": "Maharashtra (27)", "round_off": None}


def tidy(field, value):
    """Allows formatting differences only: day-first dates, and numbers sent as text."""
    if field == "invoice_date" and isinstance(value, str):
        match = re.fullmatch(r"(\d{2})[-/](\d{2})[-/](\d{4})", value)
        if match:
            day, month, year = map(int, match.groups())
            try:
                return date(year, month, day).isoformat()
            except ValueError:
                return value
    if field == "hsn" and isinstance(value, int):
        return str(value)
    if field in {"taxable_value", "cgst", "sgst", "igst", "grand_total", "round_off", "amount"} | {
        "quantity",
        "rate",
        "gst_percent",
    } and isinstance(value, str):
        try:
            return float(value.replace(",", ""))
        except ValueError:
            return value
    return value


def compare(data, expected, extra):
    """Returns (correct, total, mistakes). An unusable read scores every value as wrong."""
    data = data or {}
    pairs = [(f, data.get(f), expected[f]) for f in FIELDS]
    if extra:
        pairs += [(f, data.get(f), v) for f, v in EXTRA.items()]
    lines = data.get("line_items")
    lines = lines if isinstance(lines, list) else []
    for i, want in enumerate(expected["line_items"]):
        got = lines[i] if i < len(lines) and isinstance(lines[i], dict) else {}
        pairs += [(f"line{i + 1}.{f}", got.get(f, "(missing)"), want[f]) for f in LINE_FIELDS]
    mistakes = [
        (name, got, want) for name, got, want in pairs if tidy(name.split(".")[-1], got) != want
    ]
    if len(lines) > len(expected["line_items"]):
        mistakes.append(("line_items", len(lines), len(expected["line_items"])))
    return len(pairs) - min(len(mistakes), len(pairs)), len(pairs), mistakes


def main(path):
    key = json.loads((EVAL / "answer_key.json").read_text(encoding="utf-8"))
    run = json.loads(Path(path).read_text(encoding="utf-8"))
    for version, reads in run["reads"].items():
        totals = {"usable reads": [0, 0], "all reads": [0, 0]}
        print(f"\nPrompt {version}")
        for name, read in reads.items():
            ok, total, mistakes = compare(
                read["data"], key[name]["expected_fields"], extra=version != "v1"
            )
            for label in totals if read["data"] else ["all reads"]:
                totals[label][0] += ok
                totals[label][1] += total
            detail = mistakes if read["data"] else read["error"]
            print(f"  {name:20} {ok:3}/{total:<3} {read['seconds']:6.1f}s  {detail or ''}")
        for label, (ok, total) in totals.items():
            print(f"  {label}: {ok} / {total}")


if __name__ == "__main__":
    main(sys.argv[1])
