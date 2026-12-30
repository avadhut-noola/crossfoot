"""Guards the frozen Python reference: same flags and same 215 / 216 score."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

EVAL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(EVAL))

from gst_checks import check  # noqa: E402

ANSWER_KEY = json.loads((EVAL / "answer_key.json").read_text(encoding="utf-8"))
EXPECTED_FLAGS = {
    "01_clean_intra": [],
    "02_clean_inter": [],
    "03_mixed_rates": [],
    "04_missing_gstin": ["supplier_gstin: missing"],
    "05_wrong_total": ["grand_total: != taxable + tax"],
    "06_wrong_tax_type": ["tax type: CGST/SGST on inter-state"],
    "07_bad_gstin_check": ["supplier_gstin: invalid"],
    "08_scan_skewed": [],
    "09_blurry_photo": [],
    "10_smudged_number": ["invoice_number: missing", "grand_total: missing"],
}


def test_every_invoice_is_covered():
    assert set(ANSWER_KEY) == set(EXPECTED_FLAGS)


@pytest.mark.parametrize("name", EXPECTED_FLAGS)
def test_answer_key_flags(name):
    assert check(ANSWER_KEY[name]["expected_fields"]) == EXPECTED_FLAGS[name]


def test_saved_patram_score(tmp_path):
    # score.py rewrites patram_results.json, so run it on a copy.
    for name in ("gst_checks.py", "score.py", "answer_key.json"):
        shutil.copy(EVAL / name, tmp_path)
    run = subprocess.run(
        [sys.executable, "score.py"], cwd=tmp_path, capture_output=True, text=True, check=True
    )
    assert run.stdout.splitlines()[-1] == "215 / 216"
    fresh = json.loads((tmp_path / "patram_results.json").read_text(encoding="utf-8"))
    saved = json.loads((EVAL / "patram_results.json").read_text(encoding="utf-8"))
    assert fresh == saved


def test_reference_flags_match_python():
    # packages/gst-checks is tested against this file, so it must stay true to the Python checks.
    reference = json.loads((EVAL / "reference_flags.json").read_text(encoding="utf-8"))
    saved = json.loads((EVAL / "patram_results.json").read_text(encoding="utf-8"))
    assert reference == {
        "answer_key": {k: check(v["expected_fields"]) for k, v in ANSWER_KEY.items()},
        "patram_results": {k: check(v) for k, v in saved.items()},
    }
