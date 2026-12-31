import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { zerogpuExtractor } from "../src/zerogpu.ts";

let space: Server;
let url: string;
let calls: { name: string; data: unknown[]; token: string | undefined }[];
/** What the pretend Space sends back for a call. */
let events: string;
let status: number;

beforeEach(async () => {
  calls = [];
  status = 200;
  events = 'event: complete\ndata: [{"status": "waiting"}]\n\n';
  space = createServer((request, response) => {
    if (request.method === "GET") return response.end(events);
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const { data } = JSON.parse(Buffer.concat(chunks).toString());
      const name = request.url?.replace("/gradio_api/call/", "") ?? "";
      calls.push({ name, data, token: request.headers.authorization });
      response.statusCode = status;
      response.end('{"event_id": "e1"}');
    });
  });
  await new Promise<void>((done) => space.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(space.address() as AddressInfo).port}/`;
});
afterEach(() => new Promise((done) => space.close(done)));

test("starts a read under its own id, with the token", async () => {
  const id = await zerogpuExtractor({ url, token: "test-token" }).start(new Uint8Array([1, 2, 3]));
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(calls).toEqual([{ name: "read", data: [id, "AQID", "v2"], token: "Bearer test-token" }]);
});

test("a Space that is asleep or broken is reported at once", async () => {
  status = 503;
  await expect(zerogpuExtractor({ url }).start(new Uint8Array([1]))).rejects.toThrow("503");
});

test("passes on what the Space says about a read", async () => {
  const host = zerogpuExtractor({ url });
  expect(await host.poll("a")).toEqual({ status: "waiting" });
  const done = { status: "done", data: { grand_total: "₹1,200" }, seconds: 9.5 };
  events = `event: heartbeat\ndata: null\n\nevent: complete\ndata: ${JSON.stringify([done])}\n\n`;
  expect(await host.poll("a")).toEqual(done);
  events = 'event: complete\ndata: [{"status": "failed", "reason": "gpu_quota"}]\n\n';
  expect(await host.poll("a")).toEqual({ status: "failed", reason: "gpu_quota" });
});

test("a passing problem is not mistaken for a failed read", async () => {
  events = "event: error\ndata: null\n\n";
  expect(await zerogpuExtractor({ url }).poll("a")).toEqual({ status: "waiting" });
  status = 502;
  expect(await zerogpuExtractor({ url }).poll("a")).toEqual({ status: "waiting" });
});

test("waking a Space that cannot be reached is not an error", async () => {
  await expect(zerogpuExtractor({ url: "http://127.0.0.1:1" }).wake?.()).resolves.toBeUndefined();
});
