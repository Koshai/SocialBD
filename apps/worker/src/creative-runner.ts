import {
  beginCreativeAttempt,
  listPendingCreativeEnqueueIntents,
  markCreativeJobQueued,
  recordCreativeSubmission,
  type CreativeJobRow,
  type CreativeKind,
} from "@socialbd/db";

export type CreativeSubmitResult = { providerJobId: string } | { unknown: true };

export interface CreativeProvider {
  submit(job: CreativeJobRow): Promise<CreativeSubmitResult>;
}

export async function runCreativeSubmission(input: {
  organizationId: string;
  jobId: string;
  provider: CreativeProvider;
}) {
  const started = await beginCreativeAttempt(input.organizationId, input.jobId);
  if (!started) return { submitted: false as const };
  let result: CreativeSubmitResult;
  try {
    result = await input.provider.submit(started.job);
  } catch {
    result = { unknown: true };
  }
  const providerJobId = "providerJobId" in result ? result.providerJobId : "";
  await recordCreativeSubmission({
    organizationId: input.organizationId,
    jobId: input.jobId,
    attemptId: started.attemptId,
    providerJobId,
    unknown: !providerJobId,
  });
  return { submitted: Boolean(providerJobId) };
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
