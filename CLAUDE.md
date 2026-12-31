# Crossfoot (GST invoice checker)

Portfolio MVP: upload an Indian invoice, extract fields with Patram 1.5, run GST checks in code, let a person correct flagged fields, export JSON or Excel.

Read `docs/DECISIONS.md` and `docs/ARCHITECTURE.md` before planning. `docs/HANDOFF.md` is the background.

## Rules
- The model only reads. All validation is deterministic code.
- Missing or unreadable values are null, never guessed.
- A person always confirms invoice number, both GSTINs and grand total.
- Keep the model behind one `/extract` interface so the host can change.
- Fictional invoices only, in the repo, tests and public demo. Never commit real invoices, tokens or `.env` files.
- This is a personal project: no employer code, data or ERP connectors.
- `eval/gst_checks.py` and `eval/score.py` are a frozen reference. New GST rules go in `packages/gst-checks` (TypeScript).
- Never push, deploy or run a paid GPU job without the owner's OK.

## Layout
- `apps/web` (React site), `apps/api` (upload API), `packages/gst-checks` (rules, TypeScript), `model/` (Patram on Modal), `infra/` (AWS), `eval/` (Python reference, invoices, baseline test), `docs/`.
- Screens follow `docs/DESIGN.md`: use the values in `tokens.css` and the parts in `ui.tsx`.

## Commands
- Lint: `npm run lint` and `python -m ruff check .`
- Types and rule tests: `npm run typecheck` and `npm test`
- Run the site: `npm run dev`. Browser tests (need Chrome): `npm run e2e`
- Python tests: `python -m pytest` (Python tools: `python -m pip install -r requirements-dev.txt`, in `.venv`)
- Check the answer key: `cd eval && python gst_checks.py answer_key.json`
- Score saved Patram output: `cd eval && python score.py` (expected 215 / 216)
