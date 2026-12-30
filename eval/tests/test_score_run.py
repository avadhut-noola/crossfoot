import copy
import json
from pathlib import Path

from score_run import compare

EVAL = Path(__file__).resolve().parents[1]
KEY = json.loads((EVAL / "answer_key.json").read_text(encoding="utf-8"))
EXPECTED = KEY["01_clean_intra"]["expected_fields"]


def test_perfect_read():
    assert compare(EXPECTED, EXPECTED, False) == (28, 28, [])


def test_formatting_is_allowed_but_wrong_values_are_not():
    read = copy.deepcopy(EXPECTED)
    read.update(invoice_date="05-11-2026", grand_total="19,647.00")
    assert compare(read, EXPECTED, False)[0] == 28
    read["grand_total"] = 19648
    assert compare(read, EXPECTED, False)[:2] == (27, 28)


def test_missing_values_count_as_wrong():
    assert compare(None, EXPECTED, False)[0] < 28
    read = {**EXPECTED, "line_items": []}
    assert compare(read, EXPECTED, False)[0] == 10


def test_saved_playground_results_still_score_215():
    saved = json.loads((EVAL / "patram_results.json").read_text(encoding="utf-8"))
    scores = [compare(v, KEY[k]["expected_fields"], False)[:2] for k, v in saved.items()]
    assert tuple(map(sum, zip(*scores, strict=True))) == (215, 216)


def test_saved_modal_run():
    run = json.loads((EVAL / "runs/2026-12-31-modal.json").read_text(encoding="utf-8"))
    for version, expected in {"v1": (215, 216), "v2": (233, 234)}.items():
        reads = run["reads"][version]
        assert reads.keys() == KEY.keys()
        scores = [
            compare(read["data"], KEY[name]["expected_fields"], version != "v1")[:2]
            for name, read in reads.items()
            if name != "09_blurry_photo"
        ]
        assert tuple(map(sum, zip(*scores, strict=True))) == expected
