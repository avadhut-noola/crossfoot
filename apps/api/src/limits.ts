import { createHmac } from "node:crypto";
import type { Counter, Store } from "./store.ts";

export const PERSON_LIMIT = 2;
export const SITE_LIMIT = 8;
export const WINDOW_SECONDS = 24 * 60 * 60;
const SITE = "site";
const ATTEMPTS = 8;

/** An IPv6 user controls a whole /64, so only that part identifies them. */
export function networkOf(ip: string): string {
  if (!ip.includes(":")) return ip;
  if (/^::ffff:\d+\./i.test(ip)) return ip.slice(7);
  const [head = "", tail = ""] = ip.split("::");
  const start = head.split(":").filter(Boolean);
  const end = tail.split(":").filter(Boolean);
  const zeros = ip.includes("::") ? 8 - start.length - end.length : 0;
  const groups = [...start, ...Array<string>(Math.max(0, zeros)).fill("0"), ...end];
  return groups
    .slice(0, 4)
    .map((group) => group.toLowerCase().replace(/^0+(?=.)/, ""))
    .join(":");
}

export function limiter(store: Store, salt: string, now = () => Math.floor(Date.now() / 1000)) {
  const hash = (kind: string, value: string) =>
    `${kind}#${createHmac("sha256", salt).update(`${kind}:${value}`).digest("base64url")}`;
  const active = (counter: Counter | undefined): Counter | undefined =>
    counter && counter.expires_at > now() ? counter : undefined;

  /** Adds `step` to every counter together. Returns null if it kept losing to other requests. */
  async function change(
    ids: string[],
    step: 1 | -1,
    check: (used: (Counter | undefined)[]) => boolean,
  ) {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const seen = await store.counters(ids);
      const current = seen.map(active);
      if (!check(current)) return { ok: false, current };
      const changes = ids.flatMap((id, i) => {
        const counter = current[i];
        if (step === -1 && !counter?.used) return [];
        const expires_at = counter?.expires_at ?? now() + WINDOW_SECONDS;
        return [{ id, seen: seen[i], next: { used: (counter?.used ?? 0) + step, expires_at } }];
      });
      if (changes.length === 0 || (await store.commit(changes))) return { ok: true, current };
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 40 * (attempt + 1)));
    }
    return null;
  }

  const personIds = (ip: string, browser: string) => [
    hash("ip", networkOf(ip)),
    hash("browser", browser),
  ];

  const describe = ([ip, browser, site]: (Counter | undefined)[]) => {
    const person = [ip, browser].filter((counter) => counter !== undefined);
    const used = Math.max(0, ...person.map((counter) => counter.used));
    const full = person.filter((counter) => counter.used >= PERSON_LIMIT);
    const siteLeft = SITE_LIMIT - (site?.used ?? 0);
    const reason: "person_limit" | "site_limit" | null =
      full.length > 0 ? "person_limit" : siteLeft <= 0 ? "site_limit" : null;
    const blocking = reason === "person_limit" ? full : reason && site ? [site] : [];
    return {
      left: Math.max(0, PERSON_LIMIT - used),
      reason,
      retry_at: blocking.length ? Math.max(...blocking.map(({ expires_at }) => expires_at)) : null,
    };
  };

  return {
    personIds,
    async status(ip: string, browser: string) {
      return describe((await store.counters([...personIds(ip, browser), SITE])).map(active));
    },
    /** Uses one try: `taken`, `busy`, or the limit that stopped it. */
    async take(person: string[]) {
      const result = await change([...person, SITE], 1, (current) => !describe(current).reason);
      if (!result) return "busy" as const;
      return result.ok ? ("taken" as const) : describe(result.current);
    },
    /** For a read that failed. The site total stays used if the GPU may have started. */
    async giveBack(person: string[], gpuMayHaveStarted: boolean) {
      await change(gpuMayHaveStarted ? person : [...person, SITE], -1, () => true);
    },
  };
}
