import { afterEach, describe, expect, it, vi } from "vitest";
import run from "../../../eval/runs/2026-12-31-modal.json" with { type: "json" };
import { type AppOptions, createApp, MAX_IMAGE_BYTES, MAX_WAIT_SECONDS } from "../src/app.ts";
import type { Extractor, Poll } from "../src/extractor.ts";
import { memoryStore } from "../src/store.ts";

const BROWSER = "00000000-0000-4000-8000-000000000001";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const ORIGIN = "https://crossfoot.example";

type Answer = Record<string, unknown> & {
  invoice?: { grand_total: number };
  raw?: { grand_total: string };
};

function setup(options: Partial<AppOptions> = {}) {
  let time = 1_000_000;
  let jobs = 0;
  const answer: { poll: Poll } = { poll: { status: "waiting" } };
  const extractor = {
    host: "zerogpu" as const,
    model: "test",
    prompt: "v2",
    start: vi.fn<Extractor["start"]>(async () => `job-${++jobs}`),
    poll: vi.fn<Extractor["poll"]>(async () => answer.poll),
    cancel: vi.fn<Extractor["cancel"]>(async () => {}),
    wake: vi.fn<() => Promise<void>>(async () => {}),
  };
  const app = createApp({
    extractor,
    store: memoryStore(),
    salt: "salt",
    open: true,
    origins: [ORIGIN],
    ipOf: () => "1.1.1.1",
    now: () => time,
    ...options,
  });
  const headers = { "x-browser-id": BROWSER };
  const get = async (path: string) =>
    (await app.request(path, { headers })).json() as Promise<Answer>;
  const upload = async (body: Uint8Array = PNG, extra: Record<string, string> = {}) => {
    const all = { ...headers, "x-fictional-invoice": "yes", ...extra };
    const response = await app.request("/extract", {
      method: "POST",
      body: body as Uint8Array<ArrayBuffer>,
      headers: all,
    });
    return { code: response.status, ...((await response.json()) as object) };
  };
  return { app, extractor, answer, get, upload, pass: (s: number) => (time += s) };
}

afterEach(() => vi.restoreAllMocks());

describe("a successful read", () => {
  it("goes from upload to checked fields", async () => {
    const { answer, get, upload, extractor } = setup();
    expect(await get("/status")).toEqual({
      open: true,
      host: "zerogpu",
      left: 2,
      reason: null,
      retry_at: null,
    });
    expect(await upload()).toEqual({ code: 202, job: "job-1" });
    expect(extractor.start).toHaveBeenCalledWith(PNG);
    expect(await get("/extract/job-1")).toEqual({ status: "waiting", waited: 0 });

    answer.poll = { status: "done", data: run.reads.v2["05_wrong_total"].data, seconds: 15 };
    const done = await get("/extract/job-1");
    expect(done.invoice?.grand_total).toBe(20547);
    expect(done.findings).toMatchObject([{ code: "grand_total", severity: "error" }]);
    expect(done.raw?.grand_total).toBe("20,547.00");
    expect(await get("/status")).toMatchObject({ left: 1 });
  });
});

describe("refusals that must not start the GPU", () => {
  it.each([
    ["no notice", PNG, { "x-fictional-invoice": "" }, 400, "notice_not_accepted"],
    ["no browser id", PNG, { "x-browser-id": "x" }, 400, "browser_id_missing"],
    ["not an image", new TextEncoder().encode("%PDF-1.7"), {}, 415, "image_type"],
    ["too large", new Uint8Array(MAX_IMAGE_BYTES + 1), {}, 413, "image_too_large"],
  ])("refuses: %s", async (_, body, headers, code, error) => {
    const { upload, extractor, get } = setup();
    expect(await upload(body, headers)).toMatchObject({ code, error });
    expect(extractor.start).not.toHaveBeenCalled();
    expect(await get("/status")).toMatchObject({ left: 2 });
  });

  it("refuses everything when uploads are closed", async () => {
    const { upload, extractor, get } = setup({ open: false });
    expect(await upload()).toMatchObject({ code: 503, error: "uploads_closed" });
    expect(await get("/status")).toMatchObject({ open: false });
    expect(extractor.start).not.toHaveBeenCalled();
  });

  it("refuses a third upload", async () => {
    const { upload, extractor } = setup();
    await upload();
    await upload();
    expect(await upload()).toEqual({
      code: 429,
      error: "person_limit",
      retry_at: 1_000_000 + 86_400,
    });
    expect(extractor.start).toHaveBeenCalledTimes(2);
  });
});

describe("failures", () => {
  it("gives the try back once when a read fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { answer, get, upload } = setup();
    await upload();
    await upload();
    answer.poll = { status: "failed", reason: "no_json" };
    for (let i = 0; i < 3; i++) {
      expect(await get("/extract/job-1")).toEqual({ status: "failed", error: "read_failed" });
    }
    expect(await get("/status")).toMatchObject({ left: 1 });
  });

  it("gives the try back when the reader cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { extractor, get, upload } = setup();
    extractor.start.mockRejectedValue(new Error("budget reached"));
    expect(await upload()).toMatchObject({ code: 503, error: "reader_unavailable" });
    expect(await get("/status")).toMatchObject({ left: 2 });
  });

  it("wakes the reader when the upload page opens, but not while uploads are closed", async () => {
    const opened = setup();
    await opened.get("/status");
    expect(opened.extractor.wake).toHaveBeenCalledOnce();
    const closed = setup({ open: false });
    await closed.get("/status");
    expect(closed.extractor.wake).not.toHaveBeenCalled();
  });

  it("says when the free GPU time is used up, and gives the try back", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { answer, get, upload } = setup();
    await upload();
    answer.poll = { status: "failed", reason: "gpu_quota" };
    expect(await get("/extract/job-1")).toEqual({ status: "failed", error: "gpu_quota" });
    expect(await get("/status")).toMatchObject({ left: 2 });
  });

  it("cancels a read that waits too long", async () => {
    const { extractor, get, upload, pass } = setup();
    await upload();
    pass(MAX_WAIT_SECONDS);
    expect(await get("/extract/job-1")).toEqual({ status: "failed", error: "took_too_long" });
    expect(extractor.cancel).toHaveBeenCalledWith("job-1");
    expect(await get("/status")).toMatchObject({ left: 2 });
  });

  it("does not ask the host about a job it did not start", async () => {
    const { get, extractor } = setup();
    expect(await get("/extract/someone-else")).toEqual({ error: "job_not_found" });
    expect(extractor.poll).not.toHaveBeenCalled();
  });

  it("never logs or returns the text of an unexpected error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { extractor, get, upload } = setup();
    await upload();
    extractor.poll.mockRejectedValue(new Error("secret invoice text"));
    expect(await get("/extract/job-1")).toEqual({ error: "server_error" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret invoice text");
  });
});

it("lets only the listed websites read answers", async () => {
  const { app } = setup();
  const ask = async (origin: string) =>
    (await app.request("/status", { headers: { origin, "x-browser-id": BROWSER } })).headers.get(
      "access-control-allow-origin",
    );
  expect(await ask(ORIGIN)).toBe(ORIGIN);
  expect(await ask("https://evil.example")).toBeNull();
});
