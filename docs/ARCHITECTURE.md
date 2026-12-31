# Crossfoot architecture

Status: design agreed on 30 December 2026. Everything here is built and live at [crossfoot.amplify.app](https://crossfoot.amplify.app). Reasons for each choice are in [DECISIONS.md](DECISIONS.md).

## Principles
- The model only reads. Every check is deterministic code.
- Missing or unreadable values are `null`, never guessed.
- A person always confirms the invoice number, both GSTINs and the grand total before export.
- The model sits behind one `/extract` interface, so the host can change.
- The 10 saved samples work without the API or a GPU.

## System overview
![Services used by Crossfoot](images/architecture.svg)

The same system as a flow of steps:

```mermaid
flowchart TB
  V[Visitor] --> W[React site on Amplify]
  W -->|pick one of 10 samples| S[Saved Patram results]
  W -->|upload| Q[Image quality check]
  Q --> A[API on Lambda: /extract]
  A --> F{Uploads open and tries left}
  F -->|no| C[Message: when to retry, try a sample]
  C --> S
  F -->|yes| P[Patram 1.5 on ZeroGPU, or Modal as the backup]
  P --> N[Normalise dates and numbers]
  N --> G1[GST checks in Lambda]
  G1 --> R[Review screen]
  S --> G2[GST checks in browser]
  G2 --> R
  R -->|each correction| G2
  R --> E[Export JSON or Excel]
```

## Extraction sequence (live uploads)
```mermaid
sequenceDiagram
  actor U as Visitor
  participant W as Website
  participant A as API on Lambda
  participant H as Model host
  U->>W: Choose file and tick fictional notice
  W->>W: PDF to image, resize, check blur and darkness
  alt Image too poor
    W-->>U: Ask for a clearer image
  else Image usable
    W->>A: POST /extract
    A->>A: Check person, site and switch limits
    Note over W,A: Over a limit, the API stops here and the site offers samples
    A->>H: Start job with image and versioned prompt
    A-->>W: Job id
    W-->>U: Show "starting the reader" and offer samples
    loop Until finished
      W->>A: GET /extract/job-id
      A->>H: Is it ready
    end
    alt Valid JSON
      H-->>A: Raw JSON
      A->>A: Validate, normalise, run GST checks
      A-->>W: Fields and findings
      U->>W: Correct fields, confirm the four required ones
      W->>W: Re-run the same checks
      W-->>U: Export enabled
    else No JSON, limit reached or timeout
      H-->>A: Error
      A-->>W: Typed error code
      W-->>U: Explain, offer samples or manual entry
    end
  end
```

## Data model (in memory only)
```mermaid
erDiagram
  EXTRACTION ||--|| INVOICE : produces
  INVOICE ||--o{ LINE_ITEM : contains
  INVOICE ||--o{ FINDING : has
  INVOICE ||--o{ FIELD_REVIEW : has
  EXTRACTION {
    string source
    string model
    string prompt_version
    int duration_ms
  }
  INVOICE {
    string supplier_name
    string supplier_gstin
    string buyer_gstin
    string invoice_number
    date invoice_date
    string place_of_supply
    decimal taxable_value
    decimal cgst
    decimal sgst
    decimal igst
    decimal round_off
    decimal grand_total
  }
  LINE_ITEM {
    string description
    string hsn
    decimal quantity
    decimal rate
    decimal gst_percent
    decimal amount
  }
  FINDING {
    string code
    string severity
    string field
    string message
  }
  FIELD_REVIEW {
    string field
    string original_value
    string final_value
    boolean confirmed
  }
```

## Deployment
```mermaid
flowchart TB
  D[Pull request] --> CI[GitHub Actions: lint, test, build]
  CI --> M[main branch]
  M -->|auto build| AM[AWS Amplify: website]
  M -->|SAM deploy| L[AWS Lambda: API]
  M -->|files uploaded by hand| SP[Hugging Face Space: Patram on ZeroGPU]
  M -.->|backup, by hand| MO[Modal: Patram on an L4 or A10 GPU]
  HF[Hugging Face: Patram weights] -->|downloaded at start| SP
  AM --> L
  L -->|count tries| DB[DynamoDB: 24-hour counters]
  L -->|key kept server-side| SP
  L -.->|backup| MO
```

## Settings

| Setting | Values | Effect |
|---|---|---|
| `EXTRACTOR` | `zerogpu`, `modal`, `saved` | Who runs Patram. AWS uses `zerogpu`; `saved` is a free stand-in for the local API only |
| `SPACE_URL` | An address | The Space to call, for `zerogpu` |
| `UPLOADS_ENABLED` | `true`, `false` | Locks or opens uploads; samples always work |

A new host needs one file that implements `Extractor` in `apps/api/src/extractor.ts`. Uploads moved from Modal to ZeroGPU this way on 1 January 2027: see [the move](DECISIONS.md#move-to-zerogpu).

## Upload limits

There are no logins, so a person is only approximated by browser ID and IP address.

| Layer | Limit | Purpose |
|---|---|---|
| Per person | 2 uploads in 24 hours | Fair use; can be bypassed, and people sharing an IP share it |
| Whole site | 8 uploads a day | Keeps well inside the free GPU time |
| ZeroGPU | 5 minutes of GPU time a day | Hugging Face stops reads at the limit; nothing is billed |
| Modal budget, if used | $25 a month | Final stop on spending |

- An image rejected in the browser, or a failure on our side, does not use a person's try. Anything that starts the GPU counts towards the site limit.
- Counters are kept in DynamoDB for 24 hours under salted hashes of the IP and browser ID. The two counts and the site count change together or not at all, so simultaneous uploads cannot pass a limit. No invoice data is stored there.

## Privacy
- Visitors must confirm that an upload is a fictional or test invoice.
- Crossfoot does not save invoices or corrections, and never logs invoice contents.
- The reader keeps a result in memory for about 10 minutes. Hugging Face does not document whether it keeps anything itself. On Modal, results stay for up to 7 days, according to its docs. The upload notice describes whichever host is in use.

## Repo layout

```
apps/web/             React site, with small web copies of the sample images
packages/gst-checks/  Invoice schema, normalising, GST rules
eval/                 Reference scripts, original invoices and saved reads
apps/api/             Hono API: Lambda and local entry, model connector, upload limits
model/                Patram reader on Modal (Python)
infra/                AWS SAM template: Lambda and DynamoDB
docs/                 Architecture, lessons, decisions, model test, handoff
.github/workflows/
```
