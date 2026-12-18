/**
 * Global in-memory LLM concurrency queue (protects the 2 GB VPS).
 *
 * - default lane: at most 3 concurrent upstream calls
 * - prewarm lane: at most 2 concurrent import-prewarm calls
 *
 * State is stored on globalThis so Next.js route bundles / HMR share one limiter.
 */
export type LlmQueueLane = "default" | "prewarm";

interface PendingJob {
  lane: LlmQueueLane;
  run: () => void;
}

interface QueueState {
  active: Record<LlmQueueLane, number>;
  pending: PendingJob[];
}

const LANE_LIMITS: Record<LlmQueueLane, number> = {
  default: Math.max(1, Number(process.env.LLM_MAX_CONCURRENCY || 3) || 3),
  prewarm: Math.max(1, Number(process.env.LLM_PREWARM_CONCURRENCY || 2) || 2),
};

const globalStore = globalThis as unknown as { __lektioLlmQueue?: QueueState };

function state(): QueueState {
  if (!globalStore.__lektioLlmQueue) {
    globalStore.__lektioLlmQueue = {
      active: { default: 0, prewarm: 0 },
      pending: [],
    };
  }
  return globalStore.__lektioLlmQueue;
}

function drain(): void {
  const q = state();
  for (let i = 0; i < q.pending.length; ) {
    const job = q.pending[i];
    if (q.active[job.lane] < LANE_LIMITS[job.lane]) {
      q.pending.splice(i, 1);
      q.active[job.lane] += 1;
      job.run();
    } else {
      i += 1;
    }
  }
}

/** Run `job` when the lane has a free slot. Rejects only if `job` rejects. */
export function enqueueLlm<T>(
  job: () => Promise<T>,
  lane: LlmQueueLane = "default"
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      Promise.resolve()
        .then(job)
        .then(resolve, reject)
        .finally(() => {
          const q = state();
          q.active[lane] = Math.max(0, q.active[lane] - 1);
          drain();
        });
    };
    state().pending.push({ lane, run });
    drain();
  });
}
