import { checkInvoice } from "@crossfoot/gst-checks";
import { expect, it } from "vitest";
import { MISTAKE_CODES, makePuzzle, makeRound, ROUND_LENGTH } from "../src/spot.ts";

/** A small repeatable random number generator. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

it.each(MISTAKE_CODES)("plants exactly one mistake: %s", (code) => {
  for (let seed = 1; seed <= 200; seed++) {
    const { invoice, answers, explanation } = makePuzzle(code, seeded(seed * 7919));
    const findings = checkInvoice(invoice);
    expect(findings.map((finding) => finding.code)).toEqual([code]);
    expect(answers).toContain(findings[0]?.field);
    expect(explanation).toBe(findings[0]?.message);
  }
});

it("never repeats a kind of mistake within a round", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const codes = makeRound(seeded(seed * 7919)).map(({ code }) => code);
    expect(new Set(codes).size).toBe(ROUND_LENGTH);
  }
});
