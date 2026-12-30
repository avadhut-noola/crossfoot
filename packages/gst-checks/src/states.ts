/** GST state codes. 25 and 28 are superseded but still appear on older invoices. */
export const STATES: Readonly<Record<string, string>> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (before division)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
  "99": "Centre Jurisdiction",
};

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z]+/g, " ")
    .trim();

const CODE_BY_NAME = new Map(Object.entries(STATES).map(([code, name]) => [plain(name), code]));

export const stateName = (code: string) => `${STATES[code] ?? "unknown"} (${code})`;

/** Understands `27`, `Maharashtra`, `Maharashtra (27)` and `27-Maharashtra`; otherwise null. */
export function parseStateCode(text: string): string | null {
  const numbers = text.match(/\d+/g) ?? [];
  const name = plain(text);
  const byName = name ? (CODE_BY_NAME.get(name) ?? null) : null;
  if (numbers.length > 1) return null;
  const number = numbers[0];
  if (number === undefined) return byName;
  const code = number.padStart(2, "0");
  if (STATES[code] === undefined) return null;
  // A code and a name that disagree is a contradiction, not something to pick from.
  if (byName !== null && byName !== code) return null;
  return code;
}
