/** The one seam between Crossfoot and whichever host runs the model. */
export interface Extractor {
  model: string;
  prompt: string;
  /** Starts a read and returns the host's id for it. */
  start(image: Uint8Array): Promise<string>;
  poll(id: string): Promise<Poll>;
  cancel(id: string): Promise<void>;
}

export type Poll =
  | { status: "waiting" }
  | { status: "done"; data: unknown; seconds: number }
  | { status: "failed"; reason: string };
