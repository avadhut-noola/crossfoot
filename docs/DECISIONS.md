# Decisions

Agreed on 30 December 2026.

| Topic | Choice | Reason | Alternative |
|---|---|---|---|
| Name | Crossfoot | Accounting term for checking that rows and columns agree. Web search only; not a trademark or domain check | LineProof |
| Frontend | React, Vite, TypeScript | Static files, cheap on Amplify, no server rendering needed | Next.js |
| Backend | Hono (TypeScript) on AWS Lambda | Shares the checks package with the browser | FastAPI |
| Website host | New AWS Amplify, Basic plan | $0, deploys when `main` changes, pauses at its limits instead of billing | Older Amplify Hosting, which charges per use |
| GST checks | One TypeScript package, run in the browser and on Lambda | The browser must re-check every correction; a second Python copy could disagree | Python plus TypeScript |
| Model host | Modal today, L4 or A10 GPU, off when idle. Hugging Face ZeroGPU planned | $30 monthly credit, quick setup | Gradio on ZeroGPU, once it is proven |
| Uploads | 2 per person and 8 in total per day | Keeps GPU use inside the credit | Samples only |
| Storage | None for invoices | Privacy and cost | - |
| Pages | One page per invoice | Multi-page is untested | - |
| Licence | MIT | Simple and familiar | Apache 2.0 |

## Hosts considered for Patram
Checked 30 December 2026. Recheck before relying on these.

| Host | Finding |
|---|---|
| Modal | Scales to zero. L4 about $0.74 an hour plus CPU and memory. GPUs need a payment card |
| ZeroGPU | Free hosting needs a verified account over 30 days old. Move under way, see below |
| ECS with a GPU machine | AWS samples report about 7 to 20 minutes from idle. GPU quota defaults to 0 |
| Google Colab | Terms bar web services and remote proxies |
| Ollama | No Patram build found |
| Static Space, Gradio-Lite | No server compute or secrets |

### Planned move to ZeroGPU
Decided on 1 January 2027. ZeroGPU would make uploads free to run, with no payment card behind them.

1. **Now:** the Space runs on a friend's Hugging Face account, with their agreement, because ZeroGPU is already unlocked there.
2. **From 30 January 2027:** it moves to the project owner's account. That account was created around 29 December 2026, and free hosting needs an account over 30 days old with a verified email.

**Modal stays live until every check below passes.** The friend only hosts the Space. The API calls it with the project owner's own token, so the friend's credentials are never part of Crossfoot.

The code is ready in `model/space` and `apps/api/src/zerogpu.ts`, and works from upload to result with a stand-in for Patram. Two things shaped it:
- **The Space keeps results itself,** in memory for 10 minutes under a random id. Gradio stops a read when the caller disconnects, and the API checks back in short requests.
- **Gradio stays on version 5.** Version 6 and Patram's pinned `transformers` need different versions of `huggingface_hub`.

What Hugging Face documents (checked 1 January 2027):

| Topic | Fact |
|---|---|
| Free account | Up to 2 ZeroGPU Spaces, 5 minutes of GPU time a day |
| GPU | Half an RTX Pro 6000 with 48 GB. Patram used 17.6 GB on Modal |
| Software | Gradio only, Python 3.12 or 3.10, PyTorch 2.8 or newer |
| Time for one call | 60 seconds unless a longer time is set |

Checks before switching:

| Check | Result on 1 January 2027 |
|---|---|
| Patram loads and runs in a private Space | **Passed.** It loaded in under a minute after the build |
| All 10 samples score the same as on Modal: 233 of 234 on the 9 legible invoices | **Passed.** All 10 results are identical to Modal's, including the made-up values on the blurry invoice. Saved in `eval/runs/2027-01-01-zerogpu.json` |
| Whose daily GPU time our API calls use | **Passed.** The token's account pays, not the Space owner's: 2 reads took the project owner's account from 0 to 0.3 of 5 minutes. Calls without a token count as signed out, 2 minutes a day |
| Waiting time, and whether 8 uploads fit into a day | **Passed for GPU time.** 10 reads used 1.3 of the 5 minutes, and each took 8 to 15 seconds with the wait. The Space sleeps after 48 hours without use. A rebuild and start took 54 seconds; waking from sleep has not been tried |
| What Hugging Face keeps after a read | **Not documented.** The privacy policy (28 March 2023) and the Spaces docs say nothing about request content or give a time limit. Our own code keeps a result in memory for 10 minutes. The upload notice says so, and takes the host's name from the API, so it follows a switch by itself |

The Space is public, so that the API can use the project owner's token. Strangers can call it, but calls without our token do not use our GPU time.

Then publish the site, so the notice is ready, switch the API and test a live upload. The steps, and the way back to Modal, are in [infra/README.md](../infra/README.md#change-the-model-host).

Source: [Hugging Face: ZeroGPU](https://huggingface.co/docs/hub/spaces-zerogpu).

## Working rules
- Protected `main`, short `feat/`, `fix/` and `docs/` branches, merged by pull request. Every merge to `main` that passes CI becomes a tagged GitHub release once Amplify is serving it: a `feat:` commit raises the middle number, anything else the last one.
- Biome and strict TypeScript; Ruff for Python. Vitest, pytest and Playwright.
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
| M6 | Better experience | The steps under "M6: better experience" are done and tested on the live site |

The plan first had 30 samples in M3. Live uploads on Modal make the extra 20 unnecessary for the demo, so they were dropped. The 10 existing samples stay, because they work without a GPU. A wider accuracy test on about 50 invoices was planned and then dropped on 1 January 2027, so the accuracy score covers 10 simple invoices only.

### M6: better experience
Planned on 1 January 2027. It replaces the accuracy test. All five steps are done. The design rules are in [DESIGN.md](DESIGN.md).

| Step | What changes | Done when |
|---|---|---|
| 1. Design system | One font (Archivo), fixed sets of text sizes, spacing and colours, one icon set (Lucide), shared buttons, fields and messages, written down in `docs/DESIGN.md` | No one-off sizes or colours are left in the styles |
| 2. Review screen | Export explains what is missing instead of being greyed out, a removed line can be undone, line items fit a phone, the bottom bar takes one row, and leaving with unsaved corrections gives a warning | Each has a browser test on desktop and phone sizes |
| 3. Interactive parts | The sums are shown and update as you type, selecting a finding shows its place on a sample invoice, an optional "spot the mistake" round, progress across the samples, and a clear finish after export | Each works by keyboard and with reduced motion |
| 4. Clean-up | Generic design, padded wording, unused code and repeated documentation removed; the 2.1 MB scan and 0.8 MB photo made smaller | Impeccable's scan has no unexplained findings (its one note, a card on the home page's grey stage, is deliberate), and every sample picture loads quickly on a phone connection |
| 5. Checks | Accessibility tests in CI, then a keyboard, zoom and phone check of every screen | No serious accessibility problems, and the live site is retested |

Three choices made in step 3:
- **Places are known for the samples only.** Patram does not say where it read a value, so an uploaded invoice shows no box instead of a guessed one.
- **"Spot the mistake" makes a new invoice each time.** The checks in `packages/gst-checks` decide and explain what is wrong, so the round cannot teach a different rule.
- **Progress lasts as long as the tab,** like everything else a visitor enters.

Three choices made in step 4:
- **Black, white and one highlighter** replaced the all-green look. Marking up an invoice is what the app does, so the yellow has a meaning.
- **The first screen can be tried with one press.** See "First screen" in [DESIGN.md](DESIGN.md).
- **The site uses smaller copies of the sample images.** All 10 together went from 3.6 MB to about 0.6 MB. The originals stay in `eval/images`, because they are what Patram read.

Step 5 added `apps/web/e2e/access.spec.ts`, which runs in CI on every screen:
- axe finds no WCAG 2.2 A or AA problems at desktop and phone sizes
- the keyboard reaches the controls, with a visible focus ring that nothing covers
- nothing scrolls sideways at 400% zoom

It found one problem, now fixed: buttons in "Spot the mistake" had spoken names that differed from the words on screen. Automated checks cannot find everything, and no one has tested the site with a screen reader yet.

People should come back because the app is useful and satisfying. There are no streaks, fake urgency or nagging.

Sources: Laws of UX, GOV.UK Design System, Nielsen Norman Group, Vercel's Web Interface Guidelines and Deceptive Patterns.

## Assets
| Asset | Needed by |
|---|---|
| Logo and favicon (SVG) | M3 |
| New screenshots and demo GIF after the redesign | M6 |
| Screenshots: samples, review, findings, export | M5 |
| Demo GIF, about 20 seconds: sample, flag, fix, export | M5 |
