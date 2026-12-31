# Trust, but Verify: Architecture Lessons from an AI Invoice Reader

My view of the architecture, based on what I found while building and testing Crossfoot. Each finding shapes a part of the design. The evidence comes from the 10-invoice [Patram test on Modal](MODEL_TEST.md) of 31 December 2026.

**The main lesson:** a model that is right 215 times out of 216 can still be confidently wrong. Crossfoot therefore treats the model as a reader, never as a judge. Checks around it catch what they can, and a person confirms the rest.

```mermaid
flowchart LR
  I[Invoice image] --> Q{Clear enough to read}
  Q -->|no| R[Ask for a clearer image]
  Q -->|yes| L{Limits and budget}
  L -->|reached| S[Offer samples]
  L -->|ok| W[Wait for a GPU]
  W --> P[Patram reads]
  P --> C[GST checks in code]
  C --> H[Person confirms key fields]
  H --> E[Export]
```

| Layer | Use case | Status |
|---|---|---|
| Image quality check | 1. Blurry photo | Planned, M4 |
| GST checks | 1. Blurry photo | Built, M1 |
| Person confirms key fields | 2. Partly hidden value | Built, M3 |
| Waiting state and fallback GPU | 3. No GPU free | Fallback built in M2; waiting state planned, M4 |
| Varied samples and scoring | 4. Unfamiliar layouts | Scoring built in M2; varied samples planned, M6 |
| Notice and data limits | 5. Results kept by the host | Planned, M4 |
| Upload limits and budget | 6. Spending | Budget set; limits planned, M4 |

## 1. A blurry photo produces invented values
- **Finding:** on the blurry invoice, Patram returned numbers that are not on the page instead of null. Only 12 of 24 values were right.
- **Why it matters:** the output was valid JSON and looked normal. Neither the prompt's instruction to return null nor the JSON format gave any warning.
- **Design response:** reject poor images before they reach the model. The GST checks are the second line: they raised five errors on this read.
- **Remaining risk:** a wrong value that still adds up, or a wrong name or description, passes every rule.

## 2. A partly hidden value looks complete
- **Finding:** a smudge covers part of one invoice number. Patram returned the visible part, `NT/12`, as if it were the whole number.
- **Why it matters:** `NT/12` is a valid invoice number format, so no rule can detect the mistake.
- **Design response:** a person always confirms the invoice number, both GSTINs and the grand total before export, even when nothing is flagged.
- **Remaining risk:** people can confirm without looking. The review screen shows the image beside the fields, and changing a confirmed value clears its confirmation.

## 3. A GPU is not always free
- **Finding:** the first attempt waited over 7 minutes for an L4 and never started. With the A10 also allowed, the next runs started promptly, and the first read took 36 to 40 seconds.
- **Why it matters:** a web request cannot stay open that long, and a silent wait looks like a failure.
- **Design response:** accept either GPU type. Run uploads as background jobs, show a clear waiting message, stop after a time limit and offer samples meanwhile. A failure on our side does not use up a visitor's try.
- **Remaining risk:** both GPU types can be busy together. Samples never need a GPU, so the demo still works.

## 4. Simple samples flatter the model
- **Finding:** all 10 test invoices share a similar, simple printed layout.
- **Why it matters:** the 215 / 216 score describes these invoices, not invoices in general.
- **Design response:** say clearly that the score covers 10 simple invoices. The M6 evaluation adds varied layouts, more lines, discounts, stamps and scan damage, and publishes the new score whatever it is.
- **Remaining risk:** fictional samples are still cleaner than real paperwork. The project does not use real invoices, so it makes no claim about them.

## 5. The host keeps results after we are done
- **Finding:** Modal's documentation says results of background calls stay available for up to 7 days.
- **Why it matters:** "we do not store your invoice" is true of Crossfoot, but not of the whole system.
- **Design response:** the upload notice states the 7 days, visitors confirm that the invoice is fictional, and invoice contents are never logged. M4 looks for a way to delete results sooner.
- **Remaining risk:** a visitor can ignore the notice and upload a real invoice.

## 6. A budget cap may not be exact
- **Finding:** the $25 Modal budget is set, but I have not tested whether a running job can go slightly past it.
- **Why it matters:** the cap should be the last safeguard, not the only one.
- **Design response:** keep expected spending far below it. Limits of 2 uploads per person and 8 per day work out at about $8 a month. Only one GPU runs at a time, each read has a time limit, the GPU turns off when idle, and uploads can be switched off.
- **Remaining risk:** a small overshoot is possible.

## Principles to keep
1. The model reads; code checks; a person confirms.
2. Valid JSON is not evidence of a correct read.
3. Stop bad input early. It is cheaper and safer than detecting bad output.
4. Keep a path that needs no GPU.
5. State limits and unknowns openly, including untested ones.
