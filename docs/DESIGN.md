# Design system

Crossfoot should feel like a careful accountant's desk: green columnar paper, white documents, a red pencil for errors. The values live in [`tokens.css`](../apps/web/src/tokens.css) and the shared parts in [`ui.tsx`](../apps/web/src/ui.tsx). A test fails if the styles use any other size, spacing or colour.

## Type
One font everywhere: Archivo. Digits in fields line up in columns.

| Value | Size | Use |
|---|---|---|
| `--text-xl` | 28 to 40 px, by screen width | One screen title |
| `--text-lg` | 20 px | Section headings, the introduction, the brand |
| `--text-md` | 16 px | Everything else, including fields, so phones do not zoom in |
| `--text-sm` | 14 px | Messages under fields, table headings, notes |

## Spacing
`--space-1` to `--space-7`: 4, 8, 12, 16, 24, 32 and 48 px. Use 4 to 8 inside a part, 12 to 16 between parts, and 24 or more between sections. Corners are 6 px and controls are at least 44 px tall.

## Colour
| Value | Meaning |
|---|---|
| `--brand` | Main actions, links and passed checks |
| `--error` | A check failed |
| `--warning` | Worth a look, may be fine |
| `--changed` | Edited by a person, and the keyboard focus ring |
| `--ink-soft` | Notes, and checks that could not run |

Colour is never the only sign. A status always has its icon and words.

## Shared parts
| Part | Use |
|---|---|
| `Button` | `primary` for the one main action on a screen, `secondary` for the rest, `quiet` for small actions beside other content |
| `ButtonLink` | Looks like a button, but goes to another screen |
| `StatusText` | Passed, error, warning or not checked |
| `Checkbox` | A tick box whose whole line can be pressed |
| `Panel` | A screen with a single message or task |

## Icons
Lucide only, 20 px, always next to words. The one exception is the bin beside a line item, which has a spoken label. Phones hide some icons to save space, never the words.

## Behaviour
- Never grey out the main action of a review. Let people press it, then show what is missing and take them there.
- Offer undo instead of asking "are you sure?". Leaving the page with unsaved work is the one exception, because it cannot be undone.
- Show the sum, not only the verdict, and update it as people type.
- When a field has the focus, show where its value is printed. On a phone, bring that part of the invoice to the top of the screen.
- End a task with what was done and one next step.
- No timers, streaks or celebrations. Movement is limited to scrolling, and stops when the device asks for less motion.
- Tables too narrow for their columns become small labelled forms. Nothing scrolls sideways.

## Words
Say what happened and what to do next. Use the words on a GST invoice, such as "Taxable value". No jargon, no exclamation marks and no blame.
