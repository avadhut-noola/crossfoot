# Crossfoot

Reads an Indian GST invoice, checks it with plain code, lets a person correct it, and exports JSON or Excel.

**[Try it live: crossfoot.amplify.app](https://crossfoot.amplify.app)**. The 10 samples need no upload. Uploads are limited to 2 per person and 8 in total a day, and must be fictional or test invoices.

To *crossfoot* is to check that the rows and columns of figures agree.

![Picking a sample invoice, correcting its wrong total, confirming four fields and exporting](docs/images/demo.gif)

## How it works
1. Pick one of the sample invoices, or upload a photo or PDF of a test invoice.
2. [Patram 1.5](https://huggingface.co/bharatgenai/Patram1.5-7B) reads the fields. It only reads; it never judges.
3. Code checks the GSTINs, line maths, tax type and totals.
4. A person corrects flagged fields and confirms the key ones.
5. Export JSON or Excel.

| Findings beside the invoice | Blurry photos stopped before upload |
|---|---|
| ![Review screen flagging the wrong type of tax](docs/images/review.png) | ![Upload screen refusing a blurry photo](docs/images/upload.png) |

## Architecture

The model reads, code checks and a person decides.

```mermaid
flowchart TB
  V([Visitor])

  subgraph B["Browser: React"]
    Q["Image check<br/>blurry, dark or too small?"]
    R["Review screen<br/>GST checks run on every edit"]
    S["10 saved samples"]
  end

  subgraph A["AWS: Lambda and DynamoDB"]
    L{"Upload limits<br/>2 per person, 8 per site a day"}
    X["/extract API<br/>GST checks"]
    D[("Counters only,<br/>no invoice data")]
  end

  subgraph M["Modal: GPU, off when idle"]
    P["Patram 1.5<br/>no internet, no secrets"]
  end

  V -->|upload| Q
  V -->|sample| S
  S --> R
  Q -->|clear image| L
  L <--> D
  L -->|try available| X
  X <-->|image out, JSON back| P
  X -->|fields and findings| R
  R -->|four key fields confirmed| E([Excel or JSON])
```

| Choice | Why |
|---|---|
| The model never judges | The same invoice always gets the same GST findings, and every rule has tests |
| One TypeScript rules package | The browser and the API run the same code, so they cannot disagree |
| A GPU that turns off when idle | About $0.03 per upload instead of paying all day; the cost is a wait of about 40 seconds |
| Start a job, then ask for the result | A slow start or a queue for a GPU cannot time out the request |
| One `/extract` interface | The model host can change without touching the rest of the app |
| Four required confirmations | Some misreads look valid, so no rule can catch them |

More: [full design](docs/ARCHITECTURE.md) and [Trust, but Verify](docs/ARCHITECTURE_LESSONS.md), the lessons behind these choices.

## First accuracy check
Patram 1.5 read 9 of 10 fictional invoices, with 215 of 216 values correct on those 9. On the dark, blurry one it invented some values, which the GST checks flagged. This is one simple typed layout, so it is not a general accuracy figure.

## Run it
Node 24 or newer. This opens the site with the sample invoices.

```
npm install
npm run dev
```

To try the upload screen as well, run `npm run dev:api` in a second terminal. It answers with a saved result and is free. Set `EXTRACTOR=modal` to use your own deployed Patram reader, which costs GPU time.

## Run the checks
Python 3.12 or newer, Node 24 or newer, and Chrome for the browser tests.

```
npm run lint
npm run typecheck
npm test
npm run e2e
python -m pip install -r requirements-dev.txt
python -m ruff check .
python -m pytest
```

## Documents
- [Architecture](docs/ARCHITECTURE.md)
- [Trust, but Verify](docs/ARCHITECTURE_LESSONS.md): architecture lessons from the project
- [Decisions and milestones](docs/DECISIONS.md)
- [Deploying](infra/README.md)
- [Original handoff](docs/HANDOFF.md)

## Limits
Crossfoot is a portfolio project, not tax advice. All invoices here are fictional. Do not upload real ones.

## Licence
[MIT](LICENSE)
