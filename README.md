# Crossfoot

Reads an Indian GST invoice, checks it with plain code, lets a person correct it, and exports JSON or Excel.

> **Status:** early development. There is no app to run yet. Finished so far: the design, the [GST checks](packages/gst-checks/README.md), 10 fictional test invoices and a [Patram test on Modal](docs/MODEL_TEST.md).

To *crossfoot* is to check that the rows and columns of figures agree.

## How it will work
1. Pick one of the sample invoices, or upload a test invoice.
2. [Patram 1.5](https://huggingface.co/bharatgenai/Patram1.5-7B) reads the fields. It only reads; it never judges.
3. Code checks the GSTINs, line maths, tax type and totals.
4. A person corrects flagged fields and confirms the key ones.
5. Export JSON or Excel.

## First accuracy check
Patram 1.5 read 9 of 10 fictional invoices, with 215 of 216 values correct on those 9. It could not read the dark, blurry one. This is one simple typed layout, so it is not a general accuracy figure.

## Run the checks
Python 3.12 or newer and Node 22 or newer.

```
npm install
npm run lint
npm run typecheck
npm test
python -m pip install -r requirements-dev.txt
python -m ruff check .
python -m pytest
```

## Documents
- [Architecture](docs/ARCHITECTURE.md)
- [Trust, but Verify](docs/ARCHITECTURE_LESSONS.md): architecture lessons from the project
- [Decisions and milestones](docs/DECISIONS.md)
- [Original handoff](docs/HANDOFF.md)

## Limits
Crossfoot is a portfolio project, not tax advice. All invoices here are fictional. Do not upload real ones.

## Licence
[MIT](LICENSE)
