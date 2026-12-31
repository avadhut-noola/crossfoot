import { type ClsInstance, ModalClient, TimeoutError } from "modal";
import type { Extractor } from "./extractor.ts";

const APP = "crossfoot-patram";
const PROMPT = "v2";
/** How long one status request waits for the result before answering "still waiting". */
const POLL_MS = 1500;

interface ReaderOutput {
  data: unknown;
  error: string | null;
  seconds: number;
}

interface ModalKey {
  tokenId: string;
  tokenSecret: string;
}

/** Without a key, the Modal client uses the signed-in profile on this computer. */
export function modalExtractor(key?: ModalKey): Extractor {
  const client = new ModalClient(key);
  let reader: Promise<ClsInstance> | undefined;
  const getReader = () => {
    reader ??= client.cls.fromName(APP, "Reader").then((cls) => cls.instance());
    // A failed lookup must not be remembered.
    reader.catch(() => {
      reader = undefined;
    });
    return reader;
  };

  return {
    host: "modal",
    model: "bharatgenai/Patram1.5-7B",
    prompt: PROMPT,
    async start(image) {
      const call = await (await getReader()).method("read").spawn([image, PROMPT]);
      return call.functionCallId;
    },
    async poll(id) {
      const call = await client.functionCalls.fromId(id);
      try {
        const output = (await call.get({ timeoutMs: POLL_MS })) as ReaderOutput;
        if (output.error) return { status: "failed", reason: output.error };
        return { status: "done", data: output.data, seconds: output.seconds };
      } catch (error) {
        const name = error instanceof Error ? error.constructor.name : "unknown";
        if (["FunctionTimeoutError", "RemoteError", "ExecutionError"].includes(name)) {
          return { status: "failed", reason: name };
        }
        if (error instanceof TimeoutError) return { status: "waiting" };
        // Probably a passing network problem. The caller's deadline ends the wait if it is not.
        console.warn("modal poll problem", name);
        return { status: "waiting" };
      }
    },
    async cancel(id) {
      await (await client.functionCalls.fromId(id)).cancel();
    },
  };
}
