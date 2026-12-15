import {
  beginCreativeAttempt,
  recordCreativeSubmission,
  type CreativeJobRow,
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
