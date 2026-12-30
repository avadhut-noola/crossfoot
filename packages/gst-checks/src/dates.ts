const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function iso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real && year >= 2000 ? date.toISOString().slice(0, 10) : null;
}

const fullYear = (text: string) => (text.length === 2 ? 2000 + Number(text) : Number(text));

/**
 * Reads ISO dates and Indian day-first dates (`05-11-2026`, `5/11/26`, `5 Nov 2026`).
 * Returns null for anything else, including month-first or impossible dates.
 */
export function parseDate(text: string): string | null {
  const value = text.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})$/.exec(value);
  if (m) return iso(fullYear(m[4] ?? ""), Number(m[3]), Number(m[1]));
  m = /^(\d{1,2})[-\s]([A-Za-z]{3,9})\.?[-,\s]+(\d{4}|\d{2})$/.exec(value);
  if (m) {
    const name = (m[2] ?? "").toLowerCase();
    const month = MONTHS.indexOf(name.slice(0, 3)) + 1;
    const spelled = name.length === 3 || name === "sept" || fullMonth(month).toLowerCase() === name;
    if (month > 0 && spelled) return iso(fullYear(m[3] ?? ""), month, Number(m[1]));
  }
  return null;
}

const fullMonth = (month: number) =>
  new Date(Date.UTC(2000, month - 1, 1)).toLocaleString("en-GB", {
    month: "long",
    timeZone: "UTC",
  });

/** Indian financial year (April to March) of an ISO date, as its starting year. */
export function financialYear(isoDate: string): number {
  const [year = 0, month = 0] = isoDate.split("-").map(Number);
  return month >= 4 ? year : year - 1;
}
