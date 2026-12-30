import { STATES } from "./states.ts";

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const FORMAT = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Check character for the first 14 characters of a GSTIN. */
export function gstinCheckCharacter(first14: string): string {
  let total = 0;
  for (let i = 0; i < 14; i++) {
    const product = ALPHABET.indexOf(first14.charAt(i)) * (i % 2 === 0 ? 1 : 2);
    total += Math.floor(product / 36) + (product % 36);
  }
  return ALPHABET.charAt((36 - (total % 36)) % 36);
}

/** Returns why a GSTIN is invalid, or null when it is well formed. It cannot prove registration. */
export function gstinProblem(gstin: string): string | null {
  if (gstin.length !== 15) return `has ${gstin.length} characters instead of 15`;
  if (!FORMAT.test(gstin)) return "does not follow the GSTIN pattern";
  if (STATES[gstin.slice(0, 2)] === undefined) return "starts with an unknown state code";
  if (gstinCheckCharacter(gstin.slice(0, 14)) !== gstin.charAt(14)) {
    return "fails its check character, so at least one character is wrong";
  }
  return null;
}

/** State code printed at the start of a GSTIN, even when a later character is wrong. */
export function gstinState(gstin: string | null): string | null {
  const code = gstin?.slice(0, 2) ?? "";
  return STATES[code] === undefined ? null : code;
}
