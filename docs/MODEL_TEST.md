# Patram test on Modal

**Decision: go.** Patram 1.5 on Modal is accurate and cheap enough for live uploads, as long as the app handles GPU queues and blurry images.

Run on 31 December 2026 with 10 fictional invoices. Model revision `02bef1f`. Raw output: `eval/runs/2026-12-31-modal.json`.

## Accuracy

| Prompt | 9 legible invoices | Blurry photo |
|---|---|---|
| v1 (original) | 215 / 216 | 11 / 22 |
| v2 (adds place of supply and round-off) | 233 / 234 | 12 / 24 |

- v1 matches the earlier playground result of 215 / 216.
- The one mistake on legible invoices is `NT/12`, a partly hidden invoice number that should be null.
- v2 read the original fields equally well, so the app uses v2.
- These 10 invoices share a simple printed style and all go to Maharashtra. Expect lower scores on other layouts, which have not been tested.

**On the blurry photo, Patram invented values instead of returning null.** The GST checks raised five errors on it, but a blurry read could still contain wrong values that no rule catches. The image quality check rejects such photos before upload.

## Speed and cost

| Measure | Result |
|---|---|
| GPU used | A10 (24 GB). No L4 was free, so the L4 is untested |
| GPU memory used by the model | 17.6 GB |
| Loading the model | 16 to 20 s |
| One page | 10 to 15 s |
| First read, from nothing running | 36 and 40 s in two runs |
| Whole test, 21 reads and the download | $0.12 |
| One upload after idle, with 60 s of idle time | about $0.03 (calculated) |
| 8 such uploads a day for a month | about $8 (calculated) |

- **GPU queue:** the first attempt waited over 7 minutes for an L4 and never started. Waiting was not billed. The app now accepts an L4 or an A10, but a queue can still happen.
- **Site limit:** 8 uploads a day stays well inside the $25 budget.

## Live uploads through AWS
Tested on 31 December 2026 with two fictional samples, sent through the deployed API to Patram on Modal.

| Upload | GPU at the start | Time to result | Result |
|---|---|---|---|
| `05_wrong_total`, PNG | Off | 38 s | Planted wrong total flagged |
| `06_wrong_tax_type`, as a PDF through the website | Still on | 15 s | One finding, as expected |

- A third upload was refused with the time to come back.
- The table held only counts, times, job ids and hashes. The API's logs held no invoice contents.
- Waiting for a busy GPU was not seen in this test.

## Still open
- Whether a running job can go past the Modal budget. This was not tested.
- Modal's docs say results of background calls stay available for up to 7 days. The upload notice says so. Deleting them sooner was not tested.
- Model code runs with no network and no secrets. Review it again before changing the pinned revision.

## Run it again
This uses paid GPU time. Sign in first with `modal token new`.

```
python -m pip install -r model/requirements.txt
cd model
modal run modal_app.py::download_weights
python run_samples.py --prompts v2 --out ../eval/runs/<name>.json
cd ../eval
python score_run.py runs/<name>.json
```
