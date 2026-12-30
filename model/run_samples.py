"""Reads sample invoices with Patram on Modal and saves the raw results. Uses paid GPU time."""

import argparse
import json
import time
from datetime import UTC, datetime
from pathlib import Path

import modal
from modal_app import MODEL_ID, REVISION, Reader, app

EVAL = Path(__file__).resolve().parents[1] / "eval"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prompts", nargs="+", default=["v1"], help="prompt versions")
    parser.add_argument("--only", nargs="+", help="invoice names, such as 01_clean_intra")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    images = sorted((EVAL / "images").glob("*.png"))
    if args.only:
        images = [path for path in images if path.stem in args.only]
    if not images:
        parser.error("no matching invoices")

    run = {
        "model": MODEL_ID,
        "revision": REVISION,
        "host": "Modal",
        "started": datetime.now(UTC).isoformat(timespec="seconds"),
        "reads": {},
    }
    with modal.enable_output(), app.run():
        reader = Reader()
        for version in args.prompts:
            reads = run["reads"][version] = {}
            for path in images:
                started = time.perf_counter()
                result = reader.read.remote(path.read_bytes(), version)
                result["round_trip_seconds"] = round(time.perf_counter() - started, 1)
                reads[path.stem] = result
                print(version, path.stem, result["error"] or "ok", result["round_trip_seconds"])
                # Saved after every page so that a later failure does not waste paid reads.
                args.out.write_text(
                    json.dumps(run, indent=1) + "\n", encoding="utf-8", newline="\n"
                )


if __name__ == "__main__":
    main()
