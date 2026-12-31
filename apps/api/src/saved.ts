import run from "../../../eval/runs/2026-12-31-modal.json" with { type: "json" };
import type { Extractor } from "./extractor.ts";

/** A stand-in that never reads the image. It returns Patram's saved read of one sample. */
export function savedExtractor(delayMs: number): Extractor {
  const started = new Map<string, number>();
  return {
    host: "saved",
    model: "saved sample result",
    prompt: "v2",
    async start() {
      const id = crypto.randomUUID();
      started.set(id, Date.now());
      return id;
    },
    async poll(id) {
      const since = started.get(id);
      if (since === undefined) return { status: "failed", reason: "unknown job" };
      if (Date.now() - since < delayMs) return { status: "waiting" };
      const { data, seconds } = run.reads.v2["05_wrong_total"];
      return { status: "done", data, seconds };
    },
    async cancel(id) {
      started.delete(id);
    },
  };
}
