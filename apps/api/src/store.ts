export interface Counter {
  used: number;
  /** Unix seconds. The count starts again from zero after this. */
  expires_at: number;
}

export interface Job {
  started_at: number;
  /** Per-person counters to give back if the read fails. */
  person: string[];
  finished: boolean;
}

export interface CounterChange {
  id: string;
  /** What was read before deciding, or undefined when there was no record. */
  seen: Counter | undefined;
  next: Counter;
}

/** Holds counts and job ids only. No invoice data and no raw IP addresses. */
export interface Store {
  counters(ids: string[]): Promise<(Counter | undefined)[]>;
  /** Applies every change, or none and returns false if any counter changed since it was read. */
  commit(changes: CounterChange[]): Promise<boolean>;
  saveJob(id: string, job: Job, expiresAt: number): Promise<void>;
  job(id: string): Promise<Job | undefined>;
  /** Marks a job finished. True only for the first caller, so a try is given back once. */
  finishJob(id: string): Promise<boolean>;
}

const same = (a: Counter | undefined, b: Counter | undefined) =>
  a?.used === b?.used && a?.expires_at === b?.expires_at;

/** For tests and for running on one computer. */
export function memoryStore(): Store {
  const counters = new Map<string, Counter>();
  const jobs = new Map<string, Job>();
  return {
    async counters(ids) {
      return ids.map((id) => counters.get(id));
    },
    async commit(changes) {
      if (!changes.every(({ id, seen }) => same(counters.get(id), seen))) return false;
      for (const { id, next } of changes) counters.set(id, next);
      return true;
    },
    async saveJob(id, job) {
      jobs.set(id, job);
    },
    async job(id) {
      return jobs.get(id);
    },
    async finishJob(id) {
      const job = jobs.get(id);
      if (!job || job.finished) return false;
      jobs.set(id, { ...job, finished: true });
      return true;
    },
  };
}
