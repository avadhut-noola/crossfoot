/**
 * Runs the API on this computer with counts kept in memory.
 *
 *   EXTRACTOR=saved (default)  answers with saved sample results after a few seconds; free
 *   EXTRACTOR=modal            uses the deployed Patram reader and your Modal login; costs GPU time
 */
import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { createApp } from "./app.ts";
import { modalExtractor } from "./modal.ts";
import { savedExtractor } from "./saved.ts";
import { memoryStore } from "./store.ts";

const kind = process.env.EXTRACTOR ?? "saved";
if (kind !== "saved" && kind !== "modal") throw new Error(`Unknown EXTRACTOR: ${kind}`);

const app = createApp({
  extractor:
    kind === "modal"
      ? modalExtractor()
      : savedExtractor(Number(process.env.SAVED_DELAY_MS ?? 4000)),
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
