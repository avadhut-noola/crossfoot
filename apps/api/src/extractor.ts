/** The one seam between Crossfoot and whichever host runs the model. */
export interface Extractor {
  /** Who runs the model. The upload notice names them. */
  host: "modal" | "zerogpu" | "saved";
  model: string;
  prompt: string;
  /** Starts a read and returns the host's id for it. */
  start(image: Uint8Array): Promise<string>;
  poll(id: string): Promise<Poll>;
  cancel(id: string): Promise<void>;
  /** Starts a sleeping host, so it is ready when the upload comes. */
  wake?(): Promise<void>;
}

export type Poll =
  | { status: "waiting" }
  | { status: "done"; data: unknown; seconds: number }
  | { status: "failed"; reason: string };
