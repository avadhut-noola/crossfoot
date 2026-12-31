import { randomUUID } from "node:crypto";
import type { Extractor } from "./extractor.ts";

const PROMPT = "v2";
const TIMEOUT_MS = 10_000;

type SpaceResult =
  | { status: "waiting" }
  | { status: "done"; data: unknown; seconds: number }
  | { status: "failed"; reason: string };

export interface SpaceOptions {
  /** The app's own address, such as https://owner-name.hf.space */
  url: string;
  /** Hugging Face counts the GPU time against this token's account. */
  token?: string | undefined;
}

/** The value in Gradio's "complete" event, or undefined if the call did not finish. */
function answerIn(events: string): unknown {
  const data = /^event: complete\r?\ndata: (.*)$/m.exec(events)?.[1];
  return data === undefined ? undefined : (JSON.parse(data) as unknown[])[0];
}

/** Patram on Hugging Face ZeroGPU. See model/space/jobs.py for the other side. */
export function zerogpuExtractor({ url, token }: SpaceOptions): Extractor {
  const base = `${url.replace(/\/$/, "")}/gradio_api/call`;
  const authorization: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};

  /** Queues a call and returns its event id. The work goes on without anyone listening. */
  async function send(name: string, data: unknown[]): Promise<string> {
    const answer = await fetch(`${base}/${name}`, {
      method: "POST",
      headers: { ...authorization, "content-type": "application/json" },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!answer.ok) throw new Error(`Space answered ${answer.status}`);
    return ((await answer.json()) as { event_id: string }).event_id;
  }

  async function ask(name: string, data: unknown[]): Promise<unknown> {
    const event = await send(name, data);
    const answer = await fetch(`${base}/${name}/${event}`, {
      headers: authorization,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!answer.ok) throw new Error(`Space answered ${answer.status}`);
    return answerIn(await answer.text());
  }

  return {
    host: "zerogpu",
    model: "bharatgenai/Patram1.5-7B",
    prompt: PROMPT,
    async start(image) {
      const job = randomUUID();
      await send("read", [job, Buffer.from(image).toString("base64"), PROMPT]);
      return job;
    },
    async poll(id) {
      try {
        const result = (await ask("result", [id])) as SpaceResult | undefined;
        return result ?? { status: "waiting" };
      } catch (error) {
        // Probably a passing network problem. The caller's deadline ends the wait if it is not.
        console.warn("space poll problem", error instanceof Error ? error.name : "unknown");
        return { status: "waiting" };
      }
    },
    async cancel(id) {
      await ask("forget", [id]);
    },
    async wake() {
      // Any visit wakes the Space. The answer does not matter, so do not wait long for it.
      await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(2000) }).catch(() => {});
    },
  };
}
