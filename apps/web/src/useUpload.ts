import { useCallback, useRef, useState } from "react";
import { ApiError, type Done, getRead, startRead } from "./api.ts";
import type { Doc } from "./doc.ts";
import type { PreparedImage } from "./image.ts";

const POLL_MS = 2500;
/** A little longer than the API's own limit, so that the API normally answers first. */
const GIVE_UP_MS = 9 * 60 * 1000;

export type UploadState =
  | { phase: "idle" }
  | { phase: "reading"; since: number }
  | { phase: "failed"; code: string; retryAt: number | null; image: string }
  | { phase: "ready"; id: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForRead(job: string): Promise<Done> {
  const end = Date.now() + GIVE_UP_MS;
  while (Date.now() < end) {
    await wait(POLL_MS);
    try {
      const answer = await getRead(job);
      if (answer.status === "done") return answer;
      if (answer.status === "failed") throw new ApiError(answer.error);
    } catch (error) {
      // A dropped connection should not lose a read that is still running.
      const passing = error instanceof ApiError && ["offline", "server_error"].includes(error.code);
      if (!passing) throw error;
    }
  }
  throw new ApiError("took_too_long");
}

/** Lives in App, so a read carries on while the visitor looks at the samples. */
export function useUpload(addDoc: (doc: Doc) => void) {
  const [state, setState] = useState<UploadState>({ phase: "idle" });
  const count = useRef(0);

  const nextDoc = (image: string) => ({
    id: `upload-${++count.current}`,
    title: "Your invoice",
    image,
  });

  const send = async (image: PreparedImage) => {
    setState({ phase: "reading", since: Date.now() });
    try {
      const { job } = await startRead(image.blob);
      const answer = await waitForRead(job);
      const doc: Doc = {
        ...nextDoc(image.url),
        note: "Compare every value with the image. Patram can misread text and still sound sure.",
        raw: answer.raw,
        readBy: `Read by Patram 1.5 just now, in ${Math.round(answer.seconds)} seconds.`,
        source: {
          model: "Patram 1.5",
          model_id: answer.model,
          prompt: answer.prompt,
          read_at: answer.read_at,
        },
      };
      addDoc(doc);
      setState({ phase: "ready", id: doc.id });
    } catch (error) {
      const known = error instanceof ApiError ? error : new ApiError("server_error");
      setState({ phase: "failed", code: known.code, retryAt: known.retryAt, image: image.url });
    }
  };

  const fillInByHand = (image: string) => {
    const doc: Doc = {
      ...nextDoc(image),
      note: "Nothing was read. Type the values in and the checks will run as you go.",
      raw: null,
      readBy: "Filled in by hand.",
      source: {
        model: "None",
        model_id: "none",
        prompt: "none",
        read_at: new Date().toISOString(),
      },
    };
    addDoc(doc);
    setState({ phase: "idle" });
    location.hash = `#/${doc.id}`;
  };

  const reset = useCallback(() => setState({ phase: "idle" }), []);
  return { state, send, fillInByHand, reset };
}
