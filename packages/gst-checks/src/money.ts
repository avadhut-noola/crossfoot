/** Rounds half away from zero, correcting binary noise such as 1.005 * 100 = 100.49999999999999. */
export function toPaise(rupees: number): number {
  const paise = Math.abs(rupees) * 100;
  const rounded = Math.round(paise * (1 + Number.EPSILON * 4));
  return rupees < 0 ? -rounded : rounded;
}

export function formatRupees(paise: number): string {
  const amount = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(paise) / 100);
  return `${paise < 0 ? "-" : ""}₹${amount}`;
}
