import { describe, expect, it } from "vitest";
import { limiter, networkOf, SITE_LIMIT } from "../src/limits.ts";
import { memoryStore, type Store } from "../src/store.ts";

const HOUR = 3600;

/** Adds random delays, so simultaneous requests really overlap. */
function slowStore(): Store {
  const store = memoryStore();
  const pause = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 5));
  return {
    ...store,
    async counters(ids) {
      const result = await store.counters(ids);
      await pause();
      return result;
    },
    async commit(changes) {
      await pause();
      return store.commit(changes);
    },
  };
}

function setup(store = memoryStore()) {
  let time = 1_000_000;
  const limits = limiter(store, "salt", () => time);
  return {
    limits,
    take: (ip: string, browser: string) => limits.take(limits.personIds(ip, browser)),
    pass: (seconds: number) => {
      time += seconds;
    },
  };
}

describe("per person", () => {
  it("refuses a third upload and says when to come back", async () => {
    const { take, pass } = setup();
    expect(await take("1.1.1.1", "a")).toBe("taken");
    pass(HOUR);
    expect(await take("1.1.1.1", "a")).toBe("taken");
    expect(await take("1.1.1.1", "a")).toEqual({
      left: 0,
      reason: "person_limit",
      retry_at: 1_000_000 + 24 * HOUR,
    });
  });

  it("counts a new browser on the same network, and the same browser on a new network", async () => {
    const { take } = setup();
    await take("1.1.1.1", "a");
    await take("1.1.1.1", "b");
    expect(await take("1.1.1.1", "c")).toMatchObject({ reason: "person_limit" });
    await take("2.2.2.2", "a");
    expect(await take("3.3.3.3", "a")).toMatchObject({ reason: "person_limit" });
  });

  it("starts again after 24 hours", async () => {
    const { take, pass } = setup();
    await take("1.1.1.1", "a");
    await take("1.1.1.1", "a");
    pass(24 * HOUR - 1);
    expect(await take("1.1.1.1", "a")).toMatchObject({ reason: "person_limit" });
    pass(1);
    expect(await take("1.1.1.1", "a")).toBe("taken");
  });

  it("holds when one person sends many uploads at once", async () => {
    const { take } = setup(slowStore());
    const results = await Promise.all(Array.from({ length: 6 }, () => take("1.1.1.1", "a")));
    expect(results.filter((result) => result === "taken").length).toBeLessThanOrEqual(2);
    expect(results).toContain("taken");
  });
});

describe("whole site", () => {
  it("stops at the daily total, even when requests arrive together", async () => {
    const { take } = setup(slowStore());
    const people = Array.from({ length: 30 }, (_, i) => take(`10.0.0.${i}`, `browser-${i}`));
    const taken = (await Promise.all(people)).filter((result) => result === "taken").length;
    expect(taken).toBeGreaterThan(0);
    expect(taken).toBeLessThanOrEqual(SITE_LIMIT);

    let total = taken;
    for (let i = 0; i < SITE_LIMIT + 2; i++) {
      if ((await take(`10.0.1.${i}`, `late-${i}`)) === "taken") total++;
    }
    expect(total).toBe(SITE_LIMIT);
    expect(await take("9.9.9.9", "z")).toMatchObject({ reason: "site_limit" });
  });
});

describe("giving a try back", () => {
  it("returns the person's try but keeps the site's when the GPU may have started", async () => {
    const { limits } = setup();
    const person = limits.personIds("1.1.1.1", "a");
    for (let i = 0; i < SITE_LIMIT; i++) {
      expect(await limits.take(person)).toBe("taken");
      await limits.giveBack(person, true);
    }
    expect(await limits.status("1.1.1.1", "a")).toMatchObject({ left: 2, reason: "site_limit" });
  });

  it("returns both when nothing started", async () => {
    const { limits } = setup();
    const person = limits.personIds("1.1.1.1", "a");
    for (let i = 0; i < SITE_LIMIT * 2; i++) {
      expect(await limits.take(person)).toBe("taken");
      await limits.giveBack(person, false);
    }
  });
});

it("never stores the address itself", () => {
  const { limits } = setup();
  expect(limits.personIds("1.2.3.4", "browser-id").join()).not.toMatch(/1\.2\.3\.4|browser-id/);
});

it("treats one IPv6 network as one person", () => {
  expect(networkOf("2001:db8:1:2:aaaa::1")).toBe(networkOf("2001:0db8:0001:0002:ffff:1:2:3"));
  expect(networkOf("2001:db8:1:2::1")).not.toBe(networkOf("2001:db8:1:3::1"));
  expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0");
  expect(networkOf("::1")).toBe("0:0:0:0");
  expect(networkOf("::ffff:1.2.3.4")).toBe("1.2.3.4");
  expect(networkOf("1.2.3.4")).toBe("1.2.3.4");
});
