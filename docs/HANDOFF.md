# Handoff (30 December 2026)

## Decided
- Product: GST invoice checker, built as a personal MVP.
- Flow: upload, extract, GST checks, human review, export JSON or Excel.
- Lowest cost first: website on AWS Amplify, model on Hugging Face ZeroGPU.
- Saved results for sample invoices, so visitors see output without using a GPU.
- Out of scope for now: logins, purchase order matching, e-invoice QR checks, any ERP connection.

## Settled since this handoff
- Name, frameworks, repo layout, licence, model host and where the checks run: see [DECISIONS.md](DECISIONS.md).
- Modal replaces ZeroGPU as the first model host. ZeroGPU is an optional later trial.
- The current design is in [ARCHITECTURE.md](ARCHITECTURE.md); the sketch and build order below are kept as history.

## First architecture sketch
```mermaid
flowchart LR
  U[Visitor] --> W[Website on Amplify]
  W -->|sample invoice| S[Saved results]
  W -->|new upload| Q[Image quality check]
  Q --> E["/extract interface"]
  E --> P[Patram 1.5 on ZeroGPU]
  P --> N[Normalise dates and numbers]
  S --> G[GST checks]
  N --> G
  G --> R[Human review]
  R --> X[Export JSON or Excel]
```

## Model facts
- `bharatgenai/Patram1.5-7B`, Apache 2.0, about 16 GB. Hugging Face login and access form required.
- Model card: torch 2.10.0, transformers 4.57.6, `trust_remote_code=True`. vLLM needs the repo's custom patch.
- Card lists English and code-mixed pages. Hindi and Marathi are untested here.
- No public API yet, only a waitlist.

## Hosting facts (checked December 2026; recheck before relying on them)
- ZeroGPU: Gradio only. Free account must be over 30 days old with verified email; up to 2 Spaces. Daily GPU quota: 2 min signed out, 5 min free account.
- To verify: whether calls from our own website count against the visitor's quota or ours.
- To verify: that Patram loads and runs on ZeroGPU. Not yet tried.
- Fargate has no GPU support. Always-on EC2 g6.xlarge in Mumbai is about $705/month, so avoid it.
- Later option: Modal, about $1.50 per active hour on an A10 (estimate), $30/month credit.

## Test results: BharatGen Playground, Extract with JSON Schema
10 fictional invoices, one simple typed layout. 9 read; 215 of 216 values correct on those 9. Dates were scored after converting to ISO.

| Case | Result |
|---|---|
| 01-03 clean, 08 tilted scan | All correct |
| 04 missing GSTIN | Returned null |
| 05-07 wrong total, tax type, GSTIN | Copied faithfully; GST checks caught all three |
| 09 dark blurry photo | Failed twice, no usable JSON |
| 10 ink over values | Total null, but invoice number returned as partial `NT/12` |

Not tested: handwriting, stamps, dense tables, multiple pages, Hindi or Marathi.
Playground: 10 credits a page, 910 of 1,000 left. Uploads there are used for training, so fictional files only.

## Known gaps in `eval/gst_checks.py`
- Partial values such as `NT/12` pass.
- Uses buyer state instead of place of supply.
- No date conversion, duplicate detection, HSN checks or unit tests.

## Build order
1. Repo setup, architecture and decisions.
2. GST checks as a tested package.
3. Prove Patram on ZeroGPU behind `/extract`. Do this before the full UI, since it is the biggest unknown.
4. Review screen, saved samples, export.
5. About 50 varied invoices, compared with Qwen3.5-9B; publish results in the README.
