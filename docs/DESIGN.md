# Design system

Crossfoot should feel like marking up a printed invoice: black ink on white paper, one yellow highlighter, a red pencil for errors and a blue pen for corrections. The values live in [`tokens.css`](../apps/web/src/tokens.css) and the shared parts in [`ui.tsx`](../apps/web/src/ui.tsx). A test fails if the styles use any other size, spacing or colour.

## Type
One font everywhere: Archivo. Digits in fields line up in columns.

| Value | Size | Use |
|---|---|---|
| `--text-hero` | 36 to 60 px, by screen width | The home page headline only |
| `--text-xl` | 28 to 40 px, by screen width | One screen title |
| `--text-lg` | 20 px | Section headings, the introduction, the brand |
| `--text-md` | 16 px | Everything else, including fields, so phones do not zoom in |
| `--text-sm` | 14 px | Messages under fields, table headings, notes |

## Spacing
`--space-1` to `--space-7`: 4, 8, 12, 16, 24, 32 and 48 px. Use 4 to 8 inside a part, 12 to 16 between parts, and 24 or more between sections. Corners are 6 px and controls are at least 44 px tall.

## Colour
| Value | Meaning |
|---|---|
| `--ink` | Text, main actions, passed checks and the keyboard focus ring |
| `--mark` | The highlighter: a value marked on an invoice, and the one button that opens the marked example |
| `--error` | A check failed |
| `--warning` | Worth a look, may be fine |
| `--changed` | Edited by a person |
| `--ink-soft` | Notes, and checks that could not run |

Yellow keeps its meaning only while it is rare, so never use it as decoration. Colour is never the only sign. A status always has its icon and words.

## Shared parts
| Part | Use |
|---|---|
| `Button` | `mark` for the example on the home page, `primary` for the one main action on a screen, `secondary` for the rest, `quiet` for small actions beside other content |
| `ButtonLink` | Looks like a button, but goes to another screen |
| `StatusText` | Passed, error, warning or not checked |
| `Checkbox` | A tick box whose whole line can be pressed |
| `Panel` | A screen with a single message or task |

## Logo
A row and a column of figures meet in one marked total, which is what crossfooting checks. It is drawn on a 16-unit grid, so its edges stay sharp at 16, 32 and 48 px. Keep `logo.svg`, `favicon.ico` and `apple-touch-icon.png` in `apps/web/public` the same.

## Icons
Lucide only, 20 px, always next to words. The one exception is the bin beside a line item, which has a spoken label. Phones hide some icons to save space, never the words.

## Behaviour
- Never grey out the main action of a review. Let people press it, then show what is missing and take them there.
- Offer undo instead of asking "are you sure?". Leaving the page with unsaved work is the one exception, because it cannot be undone.
- Show the sum, not only the verdict, and update it as people type.
- When a field has the focus, show where its value is printed. On a phone, bring that part of the invoice to the top of the screen.
- End a task with what was done and one next step.
- No timers, streaks or celebrations. The only movement is scrolling, the highlighter's short sweep and the playful line on the home page. All of it stops when the device asks for less motion.
- Tables too narrow for their columns become small labelled forms. Nothing scrolls sideways.

## First screen
The home page opens with the app at work, not a picture of it. Press a total, and the highlighter moves to its figures while the card below shows the sum. "What if the total said…" corrects it in blue pen and the check passes.

- **One press, no typing.** Visitors choose the cheapest path, so the first try costs one press ([interaction cost](https://www.nngroup.com/articles/interaction-cost-definition/)).
- **A quiet hint beside it:** "Press a total to see how it is checked." No pop-ups or pulsing dots.
- **The answer appears at once, next to the press** ([microinteractions](https://www.nngroup.com/articles/microinteractions/), [Doherty threshold](https://lawsofux.com/doherty-threshold/)).
- **Nothing jumps.** The card keeps its height between totals.
- **One playful line above the headline.** Jumbled digits settle into a short joke, and each press shows another. It is small and grey, moves only once per press, and stays still when the device asks for less motion. The jokes are about sums and never about the visitor's own invoice.
- It uses the real sample, sums and checks, so it cannot promise something the app does not do.

Ramp's home page, which shows an invoice beside its filled-in fields, inspired the layout. A small effect in the navigation bar was considered and dropped, because it would not show what Crossfoot does.

## Words
Say what happened and what to do next. Use the words on a GST invoice, such as "Taxable value". No jargon, no exclamation marks and no blame.
