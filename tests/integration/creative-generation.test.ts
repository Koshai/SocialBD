import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  creativeConsumersReady,
  fakeCreativeProvider,
  recoverCreativeEnqueue,
  runCreativeSubmission,
} from "../../apps/worker/src/creative-runner";
import {
  CreativeConflictError,
  CreativeDeniedError,
  beginCreativeAttempt,
  countCreativeAttempts,
  createGenerationJob,
  getCreativeJob,
  listUnenqueuedCreativeJobs,
  markCreativeJobQueued,
  recoverAbandonedCreativeSubmissions,
  releaseCreativeReservation,
  settleCreativeReservation,
} from "../../packages/db/src/creative-generation";
import { acceptanceEnv, assertAcceptanceEnv } from "../harness/acceptance-env.mjs";

const { Pool } = createRequire(path.resolve("packages/db/package.json"))("pg");
const workerRequire = createRequire(path.resolve("apps/worker/package.json"));
const { Queue } = workerRequire("bullmq");
const { Redis } = workerRequire("ioredis");
const env = acceptanceEnv();
assertAcceptanceEnv(env);

async function organization() {
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  const id = randomUUID();
  await pool.query(
    `insert into organization (id, name, slug, created_at) values ($1, 'Creative', $2, now())`,
    [id, `creative-${id}`],
  );
  await pool.end();
  return id;
}

async function entitle(organizationId: string, jobs: number, micro: number) {
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  await pool.query(
    `insert into creative_entitlement (organization_id, daily_job_limit, daily_micro_unit_limit, currency)
     values ($1, $2, $3, 'USD')`,
    [organizationId, jobs, micro],
  );
  await pool.end();
}

describe("creative generation foundation", () => {
  it("isolates tenants, reserves once, and conflicts on a different fingerprint", async () => {
    const organizationId = await organization();
    const other = await organization();
    await entitle(organizationId, 2, 5_000_000);
    const first = await createGenerationJob({
      organizationId,
      kind: "image",
      idempotencyKey: "same",
      request: { prompt: "one" },
      quoteMicroUnits: 1_000_000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    });
    const replay = await createGenerationJob({
      organizationId,
      kind: "image",
      idempotencyKey: "same",
      request: { prompt: "one" },
      quoteMicroUnits: 1_000_000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    });
    expect(replay.job.id).toBe(first.job.id);
    await expect(createGenerationJob({
      organizationId,
      kind: "image",
      idempotencyKey: "same",
      request: { prompt: "two" },
      quoteMicroUnits: 1_000_000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    })).rejects.toBeInstanceOf(CreativeConflictError);
    expect(await getCreativeJob(other, first.job.id)).toBeNull();
    await expect(createGenerationJob({
      organizationId: other,
      kind: "image",
      idempotencyKey: "other",
      request: { prompt: "one" },
      quoteMicroUnits: 1,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    })).rejects.toBeInstanceOf(CreativeDeniedError);
  });

  it("enforces quota, keeps enqueue intent, and does not resubmit ambiguous or duplicate work", async () => {
    const organizationId = await organization();
    await entitle(organizationId, 1, 2_000_000);
    const created = await createGenerationJob({
      organizationId,
      kind: "video",
      idempotencyKey: "quota",
      request: { prompt: "clip" },
      quoteMicroUnits: 1_000_000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-video",
    });
    await expect(createGenerationJob({
      organizationId,
      kind: "image",
      idempotencyKey: "second",
      request: { prompt: "still" },
      quoteMicroUnits: 1,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    })).rejects.toBeInstanceOf(CreativeDeniedError);
    expect(await listUnenqueuedCreativeJobs(organizationId)).toHaveLength(1);
    expect(await countCreativeAttempts(organizationId, created.job.id)).toBe(0);
    await markCreativeJobQueued(organizationId, created.job.id);
    expect(await listUnenqueuedCreativeJobs(organizationId)).toHaveLength(0);

    const calls = { count: 0 };
    const first = await runCreativeSubmission({
      organizationId,
      jobId: created.job.id,
      provider: fakeCreativeProvider(calls, "unknown"),
    });
    const second = await runCreativeSubmission({
      organizationId,
      jobId: created.job.id,
      provider: fakeCreativeProvider(calls, "id"),
    });
    expect(first.submitted).toBe(false);
    expect(second.submitted).toBe(false);
    expect(calls.count).toBe(1);
    expect((await getCreativeJob(organizationId, created.job.id))?.state).toBe("submission_unknown");
    expect(await releaseCreativeReservation(organizationId, created.job.id)).toBe(false);
    expect(await countCreativeAttempts(organizationId, created.job.id)).toBe(1);

    const raced = await organization();
    await entitle(raced, 1, 5_000_000);
    const pair = await Promise.allSettled([
      createGenerationJob({ organizationId: raced, kind: "image", idempotencyKey: "a", request: { prompt: "a" }, quoteMicroUnits: 1, currency: "USD", provider: "fake", providerModel: "fake-image" }),
      createGenerationJob({ organizationId: raced, kind: "image", idempotencyKey: "b", request: { prompt: "b" }, quoteMicroUnits: 1, currency: "USD", provider: "fake", providerModel: "fake-image" }),
    ]);
    expect(pair.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(pair.filter((item) => item.status === "rejected")).toHaveLength(1);
  });

  it("settles one provider submission and ignores a duplicate delivery", async () => {
    const organizationId = await organization();
    await entitle(organizationId, 2, 5_000_000);
    const created = await createGenerationJob({
      organizationId,
      kind: "image",
      idempotencyKey: "settle",
      request: { prompt: "still" },
      quoteMicroUnits: 1_500_000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    });
    await markCreativeJobQueued(organizationId, created.job.id);
    const calls = { count: 0 };
    const provider = fakeCreativeProvider(calls, "id");
    await runCreativeSubmission({ organizationId, jobId: created.job.id, provider });
    await runCreativeSubmission({ organizationId, jobId: created.job.id, provider });
    expect(calls.count).toBe(1);
    expect(await settleCreativeReservation({ organizationId, jobId: created.job.id, settledMicroUnits: 1_250_000 })).toBe(true);
    expect(await beginCreativeAttempt(organizationId, created.job.id)).toBeNull();
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    const reservation = await pool.query(
      `select status, settled_micro_units from creative_usage_reservation where job_id = $1 and organization_id = $2`,
      [created.job.id, organizationId],
    );
    await pool.end();
    expect(reservation.rows[0]?.status).toBe("settled");
    expect(String(reservation.rows[0]?.settled_micro_units)).toBe("1250000");
  });

  it("recovers enqueue intent with a stable job id and does not submit twice", async () => {
    const organizationId = await organization();
    await entitle(organizationId, 2, 5_000_000);
    const created = await createGenerationJob({
      organizationId,
      kind: "image",
      idempotencyKey: "recover-enqueue",
      request: { prompt: "still" },
      quoteMicroUnits: 1000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    });
    const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
    const image = new Queue("creative-image", { connection });
    const video = new Queue("creative-video", { connection });
    const calls = { count: 0 };
    await image.add("image", { organizationId, jobId: created.job.id }, {
      jobId: created.job.id,
      removeOnComplete: false,
      removeOnFail: false,
    });
    const afterRestart = await recoverCreativeEnqueue({ image, video });
    const again = await Promise.all([
      recoverCreativeEnqueue({ image, video }),
      recoverCreativeEnqueue({ image, video }),
    ]);
    expect(afterRestart).toContain(created.job.id);
    expect(again.flat()).toEqual([]);
    const queued = await image.getJob(created.job.id);
    expect(queued?.id).toBe(created.job.id);
    expect(await queued?.getState()).toBe("waiting");
    await runCreativeSubmission({
      organizationId,
      jobId: created.job.id,
      provider: fakeCreativeProvider(calls, "id"),
    });
    await recoverCreativeEnqueue({ image, video });
    await runCreativeSubmission({
      organizationId,
      jobId: created.job.id,
      provider: fakeCreativeProvider(calls, "id"),
    });
    expect(calls.count).toBe(1);
    await queued?.remove();
    await image.close();
    await video.close();
    await connection.quit();
  });

  it("marks an abandoned running attempt unknown and leaves an active attempt alone", async () => {
    const organizationId = await organization();
    await entitle(organizationId, 2, 5_000_000);
    const abandoned = await createGenerationJob({
      organizationId,
      kind: "video",
      idempotencyKey: "abandoned",
      request: { prompt: "clip" },
      quoteMicroUnits: 1000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-video",
    });
    const active = await createGenerationJob({
      organizationId,
      kind: "image",
      idempotencyKey: "active",
      request: { prompt: "still" },
      quoteMicroUnits: 1000,
      currency: "USD",
      provider: "fake",
      providerModel: "fake-image",
    });
    await markCreativeJobQueued(organizationId, abandoned.job.id);
    await markCreativeJobQueued(organizationId, active.job.id);
    expect(await beginCreativeAttempt(organizationId, abandoned.job.id)).not.toBeNull();
    expect(await beginCreativeAttempt(organizationId, active.job.id)).not.toBeNull();
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(
      `update creative_attempt set started_at = now() - interval '10 minutes'
       where job_id = $1 and organization_id = $2`,
      [abandoned.job.id, organizationId],
    );
    await pool.end();
    const recovered = await Promise.all([
      recoverAbandonedCreativeSubmissions(),
      recoverAbandonedCreativeSubmissions(),
    ]);
    expect(recovered.flat()).toEqual([abandoned.job.id]);
    expect((await getCreativeJob(organizationId, abandoned.job.id))?.state).toBe("submission_unknown");
    expect((await getCreativeJob(organizationId, active.job.id))?.state).toBe("running");
    expect(await countCreativeAttempts(organizationId, abandoned.job.id)).toBe(1);
    expect(await beginCreativeAttempt(organizationId, abandoned.job.id)).toBeNull();
    expect(await releaseCreativeReservation(organizationId, abandoned.job.id)).toBe(false);
    const calls = { count: 0 };
    await runCreativeSubmission({
      organizationId,
      jobId: abandoned.job.id,
      provider: fakeCreativeProvider(calls, "id"),
    });
    expect(calls.count).toBe(0);
    expect(await recoverAbandonedCreativeSubmissions()).toEqual([]);
  });

  it("does not start creative consumers when the provider is unconfigured", () => {
    expect(creativeConsumersReady({ CREATIVE_GENERATION_ENABLED: "false" }).ready).toBe(false);
    const enabled = creativeConsumersReady({ CREATIVE_GENERATION_ENABLED: "true" });
    expect(enabled.ready).toBe(false);
    expect(enabled.message).toContain("Creative provider is unavailable");
    const named = creativeConsumersReady({ CREATIVE_GENERATION_ENABLED: "true", CREATIVE_PROVIDER: "gemini" });
    expect(named.ready).toBe(false);
    expect(named.message).toContain("not implemented");
  });
});
