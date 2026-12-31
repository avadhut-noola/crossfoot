# Decisions

Agreed on 30 December 2026.

| Topic | Choice | Reason | Alternative |
|---|---|---|---|
| Name | Crossfoot | Accounting term for checking that rows and columns agree. Web search only; not a trademark or domain check | LineProof |
| Frontend | React, Vite, TypeScript | Static files, cheap on Amplify, no server rendering needed | Next.js |
| Backend | Hono (TypeScript) on AWS Lambda | Shares the checks package with the browser | FastAPI |
| Website host | New AWS Amplify, Basic plan | $0, deploys when `main` changes, pauses at its limits instead of billing | Older Amplify Hosting, which charges per use |
| GST checks | One TypeScript package, run in the browser and on Lambda | The browser must re-check every correction; a second Python copy could disagree | Python plus TypeScript |
| Model host | Modal, L4 or A10 GPU, off when idle | $30 monthly credit, quick setup | Gradio on ZeroGPU |
| Uploads | 2 per person and 8 in total per day | Keeps GPU use inside the credit | Samples only |
| Storage | None for invoices | Privacy and cost | - |
| Pages | One page per invoice | Multi-page is untested | - |
| Licence | MIT | Simple and familiar | Apache 2.0 |

## Hosts considered for Patram
Checked 30 December 2026. Recheck before relying on these.

| Host | Finding |
|---|---|
| Modal | Scales to zero. L4 about $0.74 an hour plus CPU and memory. GPUs need a payment card |
| ZeroGPU | Free hosting needs a verified account over 30 days old. Possible trial from 30 January 2027 |
| ECS with a GPU machine | AWS samples report about 7 to 20 minutes from idle. GPU quota defaults to 0 |
| Google Colab | Terms bar web services and remote proxies |
| Ollama | No Patram build found |
| Static Space, Gradio-Lite | No server compute or secrets |

## Working rules
- Protected `main`, short `feat/`, `fix/` and `docs/` branches, squash merge, one tag per milestone.
- Biome and strict TypeScript; Ruff for Python. Vitest, pytest and one Playwright journey.
- `eval/gst_checks.py` and `eval/score.py` are a frozen reference. New rules go in `packages/gst-checks`.
- Prompts are versioned. The 215 / 216 baseline belongs to version 1, `eval/extract_prompt.txt`. The app uses version 2, `model/prompts/v2.txt`.

## Known faults in the Python reference
- Crashes when a line's quantity, amount or GST % is null.
- Misses unequal CGST and SGST, impossible dates and invoice numbers over 16 characters.
- `NT/12` is a valid number format, so only human confirmation can catch that partial read.

`packages/gst-checks` fixes the first two. `eval/reference_flags.json` holds the Python results both versions are tested against.

## Milestones
M0 to M5 are done. M2 was a go: see [MODEL_TEST.md](MODEL_TEST.md).

| # | Milestone | Done when |
|---|---|---|
| M0 | Documents and repo setup | Documents, lint, baseline test and CI exist |
| M1 | GST checks package | Matches Python on all 10 cases, handles nulls, every rule has pass and fail tests |
| M2 | Patram test on Modal | 10 images read; accuracy, start time, speed and cost recorded; go or no-go |
| M3 | Review screen with the 10 samples | Pick a sample, see findings, correct, confirm and export |
| M4 | Live uploads with limits | Upload, quality check, clear errors; limits pass their tests |
| M5 | Public launch | Live, with README, screenshots and GIF |
| M6 | Evaluation | About 50 invoices, Patram against Qwen3.5-9B |

The plan first had 30 samples in M3. Live uploads on Modal make the extra 20 unnecessary for the demo, so varied invoices moved to M6. The 10 existing samples stay, because they work without a GPU.

## Assets
| Asset | Needed by |
|---|---|
| Logo and favicon (SVG) | M3 |
| About 40 more fictional invoices in varied layouts | M6 |
| Screenshots: samples, review, findings, export | M5 |
| Demo GIF, about 20 seconds: sample, flag, fix, export | M5 |
