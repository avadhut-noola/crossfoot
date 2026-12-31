export interface Source {
  model: string;
  model_id: string;
  revision?: string;
  prompt: string;
  read_at: string;
}

/** An invoice to review: a sample or an upload. */
export interface Doc {
  id: string;
  title: string;
  note: string;
  image: string;
  /** Exactly what the model returned, or null when a person fills everything in. */
  raw: unknown;
  /** How and when it was read, for people. */
  readBy: string;
  source: Source;
}
