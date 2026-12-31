/**
 * Runs the API on this computer with counts kept in memory.
 *
 *   EXTRACTOR=saved (default)  answers with saved sample results after a few seconds; free
 *   EXTRACTOR=modal            uses the deployed Patram reader and your Modal login; costs GPU time
 *   EXTRACTOR=zerogpu          uses the Space at SPACE_URL, with HF_TOKEN if it is set
 */
import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { createApp } from "./app.ts";
import type { Extractor } from "./extractor.ts";
import { modalExtractor } from "./modal.ts";
import { savedExtractor } from "./saved.ts";
import { memoryStore } from "./store.ts";
import { zerogpuExtractor } from "./zerogpu.ts";

const kind = process.env.EXTRACTOR ?? "saved";
const hosts: Record<string, () => Extractor> = {
  saved: () => savedExtractor(Number(process.env.SAVED_DELAY_MS ?? 4000)),
  modal: () => modalExtractor(),
  zerogpu: () =>
    zerogpuExtractor({
      url: process.env.SPACE_URL ?? "http://127.0.0.1:7860",
      token: process.env.HF_TOKEN,
    }),
};
const extractor = hosts[kind]?.();
if (!extractor) throw new Error(`Unknown EXTRACTOR: ${kind}`);

const app = createApp({
  extractor,
  store: memoryStore(),
  salt: "local",
  open: process.env.UPLOADS_ENABLED !== "false",
  origins: ["http://localhost:5173", process.env.SITE ?? "http://localhost:4173"],
  ipOf: (c) => getConnInfo(c).remote.address ?? "unknown",
});

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () =>
  console.log(`API on http://127.0.0.1:${port}, reader: ${kind}`),
);
