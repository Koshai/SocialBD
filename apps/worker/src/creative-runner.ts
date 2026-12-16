import {
  beginCreativeAttempt,
  CREATIVE_ATTEMPT_LEASE_MS,
  listPendingCreativeEnqueueIntents,
  markCreativeJobQueued,
  recordCreativeSubmission,
  renewCreativeAttemptLease,
  type CreativeJobRow,
  type CreativeKind,
} from "@socialbd/db";

export const CREATIVE_LEASE_RENEW_MS = 30_000;
export const CREATIVE_SUBMISSION_TIMEOUT_MS = 10 * 60_000;

export type CreativeSubmitResult = { providerJobId: string } | { unknown: true };

export interface CreativeProvider {
  submit(job: CreativeJobRow): Promise<CreativeSubmitResult>;
}

function withTimeout<T>(work: Promise<T>, timeoutMs: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("submission_timeout")), timeoutMs);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function runCreativeSubmission(input: {
  organizationId: string;
  jobId: string;
  provider: CreativeProvider;
  signal?: AbortSignal;
  leaseMs?: number;
  renewEveryMs?: number;
  timeoutMs?: number;
}) {
  const started = await beginCreativeAttempt(input.organizationId, input.jobId);
  if (!started) return { submitted: false as const };
  const leaseMs = input.leaseMs ?? CREATIVE_ATTEMPT_LEASE_MS;
  const renewEveryMs = input.renewEveryMs ?? CREATIVE_LEASE_RENEW_MS;
  const timeoutMs = input.timeoutMs ?? CREATIVE_SUBMISSION_TIMEOUT_MS;
  let stopped = false;
  const renewal = setInterval(() => {
    if (stopped || input.signal?.aborted) return;
    void renewCreativeAttemptLease({
      organizationId: input.organizationId,
      jobId: input.jobId,
      attemptId: started.attemptId,
      leaseMs,
    });
  }, renewEveryMs);
  const stopRenewal = () => {
    stopped = true;
    clearInterval(renewal);
  };
  try {
    if (input.signal?.aborted) return { submitted: false as const };
    let result: CreativeSubmitResult;
    try {
      result = await withTimeout(new Promise<CreativeSubmitResult>((resolve, reject) => {
        const abort = () => reject(new Error("aborted"));
        if (input.signal?.aborted) {
          abort();
          return;
        }
        input.signal?.addEventListener("abort", abort, { once: true });
        input.provider.submit(started.job).then(resolve, reject).finally(() => {
          input.signal?.removeEventListener("abort", abort);
        });
      }), timeoutMs);
    } catch (error) {
      if (input.signal?.aborted || (error instanceof Error && error.message === "aborted")) {
        return { submitted: false as const };
      }
      result = { unknown: true };
    }
    if (input.signal?.aborted) return { submitted: false as const };
    const providerJobId = "providerJobId" in result ? result.providerJobId : "";
    await recordCreativeSubmission({
      organizationId: input.organizationId,
      jobId: input.jobId,
      attemptId: started.attemptId,
      providerJobId,
      unknown: !providerJobId,
    });
    return { submitted: Boolean(providerJobId) };
  } finally {
    stopRenewal();
  }
}

export function creativeQueueJobId(jobId: string) {
  return jobId;
}

export function creativeConsumersReady(env: NodeJS.ProcessEnv) {
  if (env.CREATIVE_GENERATION_ENABLED !== "true") {
    return { ready: false as const, message: "Creative generation is disabled." };
  }
  const provider = env.CREATIVE_PROVIDER?.trim();
  if (!provider) {
    return {
      ready: false as const,
      message: "Creative provider is unavailable. Creative consumers were not started.",
    };
  }
  return {
    ready: false as const,
    message: `Creative provider "${provider}" is not implemented. Creative consumers were not started.`,
  };
}

type CreativeQueue = {
  add(
    name: string,
    data: { organizationId: string; jobId: string },
    options: { jobId: string; removeOnComplete: false; removeOnFail: false },
  ): Promise<unknown>;
};

function duplicateQueueJob(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /already exists|job id/i.test(message);
}

export async function recoverCreativeEnqueue(queues: Record<CreativeKind, CreativeQueue>) {
  const pending = await listPendingCreativeEnqueueIntents();
  const enqueued: string[] = [];
  for (const job of pending) {
    try {
      await queues[job.kind].add(
        job.kind,
        { organizationId: job.organizationId, jobId: job.id },
        { jobId: creativeQueueJobId(job.id), removeOnComplete: false, removeOnFail: false },
      );
    } catch (error) {
      if (!duplicateQueueJob(error)) throw error;
    }
    const queued = await markCreativeJobQueued(job.organizationId, job.id);
    if (queued) enqueued.push(job.id);
  }
  return enqueued;
}

export function fakeCreativeProvider(calls: { count: number }, mode: "id" | "unknown" | "throw"): CreativeProvider {
  return {
    async submit(job) {
      calls.count += 1;
      if (mode === "throw") throw new Error("provider timed out");
      if (mode === "unknown") return { unknown: true };
      return { providerJobId: `fake-${job.id}` };
    },
  };
}
