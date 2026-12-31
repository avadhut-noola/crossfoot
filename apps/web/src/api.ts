const LOCAL_API = import.meta.env.DEV ? "http://127.0.0.1:8787" : "";
/** Empty when the site is built without an API. Uploads are then shown as closed. */
const API_URL = (import.meta.env.VITE_API_URL ?? LOCAL_API).replace(/\/$/, "");

export interface Status {
  open: boolean;
  /** Missing until the API that names it is deployed. */
  host?: "modal" | "zerogpu" | "saved";
  left: number;
  reason: "person_limit" | "site_limit" | null;
  retry_at: number | null;
}

export interface Done {
  status: "done";
  raw: unknown;
  seconds: number;
  model: string;
  prompt: string;
  read_at: string;
}

type JobAnswer = Done | { status: "waiting" } | { status: "failed"; error: string };

export class ApiError extends Error {
  code: string;
  retryAt: number | null;
  constructor(code: string, retryAt: number | null = null) {
    super(code);
    this.code = code;
    this.retryAt = retryAt;
  }
}

/** A random id that lets the API count tries. It says nothing about the person. */
function browserId(): string {
  try {
    const saved = localStorage.getItem("crossfoot-browser");
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem("crossfoot-browser", id);
    return id;
  } catch {
    return "00000000-0000-4000-8000-000000000000";
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  let body: { error?: string; retry_at?: number } | null;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...init.headers, "x-browser-id": browserId() },
      signal: AbortSignal.timeout(45_000),
    });
    body = await response.json();
  } catch {
    throw new ApiError("offline");
  }
  if (!response.ok) throw new ApiError(body?.error ?? "server_error", body?.retry_at ?? null);
  return body as T;
}

export async function getStatus(): Promise<Status> {
  if (!API_URL) return { open: false, left: 0, reason: null, retry_at: null };
  return call<Status>("/status");
}

export const startRead = (image: Blob) =>
  call<{ job: string }>("/extract", {
    method: "POST",
    body: image,
    headers: { "content-type": "image/jpeg", "x-fictional-invoice": "yes" },
  });

export const getRead = (job: string) => call<JobAnswer>(`/extract/${encodeURIComponent(job)}`);
