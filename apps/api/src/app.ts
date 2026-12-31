import { checkInvoice, normaliseInvoice } from "@crossfoot/gst-checks";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import type { Extractor } from "./extractor.ts";
import { limiter, WINDOW_SECONDS } from "./limits.ts";
import type { Store } from "./store.ts";

/** Lambda accepts 6 MB, and an image grows by a third on its way in. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Covers waiting for a GPU, loading the model and one read. */
export const MAX_WAIT_SECONDS = 8 * 60;

export interface AppOptions {
  extractor: Extractor;
  store: Store;
  salt: string;
  open: boolean;
  origins: string[];
  ipOf: (c: Context) => string;
  now?: () => number;
}

function isImage(bytes: Uint8Array): boolean {
  const starts = (...want: number[]) => want.every((byte, i) => bytes[i] === byte);
  return starts(0xff, 0xd8, 0xff) || starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
}

export function createApp(options: AppOptions) {
  const { extractor, store, salt, open, origins, ipOf } = options;
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  const limits = limiter(store, salt, now);
  const app = new Hono();

  app.use(
    cors({
      origin: origins,
      allowMethods: ["GET", "POST"],
      allowHeaders: ["content-type", "x-browser-id", "x-fictional-invoice"],
      maxAge: 3600,
    }),
  );
  app.use(async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
  });
  // Only the error's name is logged: messages could contain invoice text.
  app.onError((error, c) => {
    console.error("request failed", error.name);
    return c.json({ error: "server_error" }, 500);
  });
  app.notFound((c) => c.json({ error: "not_found" }, 404));

  const browserOf = (c: Context) => {
    const id = c.req.header("x-browser-id") ?? "";
    return /^[0-9a-f-]{36}$/i.test(id) ? id.toLowerCase() : null;
  };

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/status", async (c) => {
    const browser = browserOf(c);
    if (!browser) return c.json({ error: "browser_id_missing" }, 400);
    const [status] = await Promise.all([
      limits.status(ipOf(c), browser),
      open ? extractor.wake?.() : undefined,
    ]);
    return c.json({ open, host: extractor.host, ...status });
  });

  app.post(
    "/extract",
    bodyLimit({
      maxSize: MAX_IMAGE_BYTES,
      onError: (c) => c.json({ error: "image_too_large" }, 413),
    }),
    async (c) => {
      if (!open) return c.json({ error: "uploads_closed" }, 503);
      const browser = browserOf(c);
      if (!browser) return c.json({ error: "browser_id_missing" }, 400);
      if (c.req.header("x-fictional-invoice") !== "yes") {
        return c.json({ error: "notice_not_accepted" }, 400);
      }
      const image = new Uint8Array(await c.req.arrayBuffer());
      if (!isImage(image)) return c.json({ error: "image_type" }, 415);

      const person = limits.personIds(ipOf(c), browser);
      const taken = await limits.take(person);
      if (taken === "busy") return c.json({ error: "try_again" }, 503);
      if (taken !== "taken") return c.json({ error: taken.reason, retry_at: taken.retry_at }, 429);

      let id: string;
      try {
        id = await extractor.start(image);
      } catch (error) {
        console.error("could not start a read", error instanceof Error ? error.name : "unknown");
        await limits.giveBack(person, false);
        return c.json({ error: "reader_unavailable" }, 503);
      }
      const started_at = now();
      await store.saveJob(id, { started_at, person, finished: false }, started_at + WINDOW_SECONDS);
      return c.json({ job: id }, 202);
    },
  );

  app.get("/extract/:id", async (c) => {
    const id = c.req.param("id");
    const job = await store.job(id);
    if (!job) return c.json({ error: "job_not_found" }, 404);

    const fail = async (error: string) => {
      if (await store.finishJob(id)) await limits.giveBack(job.person, true);
      return c.json({ status: "failed", error });
    };

    const poll = await extractor.poll(id);
    if (poll.status === "failed") {
      console.warn("read failed", poll.reason);
      const known = ["image_unreadable", "gpu_quota"].includes(poll.reason);
      return fail(known ? poll.reason : "read_failed");
    }
    const waited = now() - job.started_at;
    if (poll.status === "waiting") {
      if (waited < MAX_WAIT_SECONDS) return c.json({ status: "waiting", waited });
      await extractor.cancel(id).catch(() => console.warn("could not cancel a read"));
      return fail("took_too_long");
    }
    await store.finishJob(id);
    const { invoice } = normaliseInvoice(poll.data);
    return c.json({
      status: "done",
      raw: poll.data,
      invoice,
      findings: checkInvoice(invoice),
      seconds: poll.seconds,
      model: extractor.model,
      prompt: extractor.prompt,
      read_at: new Date(now() * 1000).toISOString(),
    });
  });

  return app;
}
