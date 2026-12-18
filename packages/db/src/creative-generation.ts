import { createHash, randomUUID } from "node:crypto";

import { pool } from "./db";

export class CreativeDeniedError extends Error {
  constructor(message = "Generation is not entitled.") {
    super(message);
    this.name = "CreativeDeniedError";
  }
}

export class CreativeConflictError extends Error {
  constructor(message = "Idempotency key was reused with a different request.") {
    super(message);
    this.name = "CreativeConflictError";
  }
}

export type CreativeKind = "image" | "video";

export type CreativeJobRow = {
  id: string;
  organizationId: string;
  kind: CreativeKind;
  state: string;
  idempotencyKey: string;
  requestFingerprint: string;
  quoteMicroUnits: string;
  providerJobId: string | null;
};

type Queryable = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }>;
};

function fingerprintOf(input: unknown) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function mapJob(row: Record<string, unknown>): CreativeJobRow {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    kind: row.kind === "video" ? "video" : "image",
    state: String(row.state),
    idempotencyKey: String(row.idempotency_key),
    requestFingerprint: String(row.request_fingerprint),
    quoteMicroUnits: String(row.quote_micro_units),
    providerJobId: row.provider_job_id == null ? null : String(row.provider_job_id),
  };
}

async function transition(
  client: Queryable,
  jobId: string,
  organizationId: string,
  from: string | null,
  to: string,
  reason: string,
) {
  await client.query(
    `insert into creative_state_event (id, job_id, organization_id, from_state, to_state, reason)
     values ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), jobId, organizationId, from, to, reason],
  );
}

export async function createGenerationJob(input: {
  organizationId: string;
  kind: CreativeKind;
  idempotencyKey: string;
  request: unknown;
  quoteMicroUnits: number;
  currency: string;
  provider: string;
  providerModel: string;
}) {
  const fingerprint = fingerprintOf(input.request);
  const client = await pool.connect();
  let conflict = false;
  let created = false;
  let replay: CreativeJobRow | null = null;
  try {
    await client.query("begin");
    const entitlement = await client.query(
      `select daily_job_limit, daily_micro_unit_limit, currency
       from creative_entitlement where organization_id = $1 for update`,
      [input.organizationId],
    );
    const existing = await client.query(
      `select * from creative_job where organization_id = $1 and idempotency_key = $2 for update`,
      [input.organizationId, input.idempotencyKey],
    );
    if (existing.rows[0]) {
      await client.query("commit");
      if (String(existing.rows[0].request_fingerprint) !== fingerprint) conflict = true;
      else replay = mapJob(existing.rows[0]);
    } else {
    const row = entitlement.rows[0];
    if (!row) throw new CreativeDeniedError();
    if (String(row.currency) !== input.currency) throw new CreativeDeniedError("Currency is not entitled.");
    const usage = await client.query(
      `select count(*)::int as jobs,
              coalesce(sum(quoted_micro_units), 0)::bigint as reserved
       from creative_job j
       left join creative_usage_reservation r on r.job_id = j.id and r.status in ('reserved', 'settled')
       where j.organization_id = $1 and j.created_at >= date_trunc('day', now() at time zone 'utc')`,
      [input.organizationId],
    );
    const jobs = Number(usage.rows[0]?.jobs ?? 0);
    const reserved = BigInt(String(usage.rows[0]?.reserved ?? 0));
    if (jobs >= Number(row.daily_job_limit)) throw new CreativeDeniedError("Daily job quota is exhausted.");
    if (reserved + BigInt(input.quoteMicroUnits) > BigInt(String(row.daily_micro_unit_limit))) {
      throw new CreativeDeniedError("Daily usage quota is exhausted.");
    }
    const id = randomUUID();
    const inserted = await client.query(
      `insert into creative_job (
         id, organization_id, kind, idempotency_key, request_fingerprint, state,
         quote_micro_units, currency, input_json, provider, provider_model, enqueue_intent_at
       ) values ($1,$2,$3,$4,$5,'reserved',$6,$7,$8::jsonb,$9,$10, now())
       returning *`,
      [id, input.organizationId, input.kind, input.idempotencyKey, fingerprint, input.quoteMicroUnits, input.currency, JSON.stringify(input.request), input.provider, input.providerModel],
    );
    await client.query(
      `insert into creative_usage_reservation (
         id, job_id, organization_id, status, quoted_micro_units, currency
       ) values ($1,$2,$3,'reserved',$4,$5)`,
      [randomUUID(), id, input.organizationId, input.quoteMicroUnits, input.currency],
    );
    await transition(client, id, input.organizationId, null, "reserved", "enqueue_intent");
    await client.query("commit");
    replay = mapJob(inserted.rows[0] ?? {});
    created = true;
    }
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  if (conflict) throw new CreativeConflictError();
  return { job: replay as CreativeJobRow, replay: !created };
}

export async function markCreativeJobQueued(organizationId: string, jobId: string) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const updated = await client.query(
      `update creative_job set state = 'queued', enqueued_at = now(), updated_at = now()
       where id = $1 and organization_id = $2 and state = 'reserved' and enqueued_at is null
       returning *`,
      [jobId, organizationId],
    );
    if (updated.rows[0]) await transition(client, jobId, organizationId, "reserved", "queued", "queue_accepted");
    await client.query("commit");
    return updated.rows[0] ? mapJob(updated.rows[0]) : null;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function listUnenqueuedCreativeJobs(organizationId: string) {
  const result = await pool.query(
    `select * from creative_job
     where organization_id = $1 and enqueue_intent_at is not null and enqueued_at is null and state = 'reserved'`,
    [organizationId],
  );
  return result.rows.map(mapJob);
}

export async function listPendingCreativeEnqueueIntents() {
  const result = await pool.query(
    `select * from creative_job
     where enqueue_intent_at is not null and enqueued_at is null and state = 'reserved'
     order by enqueue_intent_at`,
  );
  return result.rows.map(mapJob);
}

export const CREATIVE_ATTEMPT_LEASE_MS = 120_000;

export async function renewCreativeAttemptLease(input: {
  organizationId: string;
  jobId: string;
  attemptId: string;
  leaseMs?: number;
}) {
  const leaseMs = input.leaseMs ?? CREATIVE_ATTEMPT_LEASE_MS;
  const result = await pool.query(
    `update creative_attempt a
     set lease_expires_at = now() + ($4::bigint * interval '1 millisecond')
     where a.id = $1 and a.organization_id = $2 and a.job_id = $3 and a.finished_at is null
       and exists (
         select 1 from creative_job j
         where j.id = a.job_id and j.organization_id = a.organization_id and j.state = 'running'
       )
     returning a.id`,
    [input.attemptId, input.organizationId, input.jobId, leaseMs],
  );
  return Boolean(result.rows[0]);
}

export async function recoverAbandonedCreativeSubmissions(leaseMs = CREATIVE_ATTEMPT_LEASE_MS) {
  const client = await pool.connect();
  const recovered: string[] = [];
  try {
    await client.query("begin");
    const abandoned = await client.query(
      `select j.id, j.organization_id, a.id as attempt_id
       from creative_job j
       join creative_attempt a on a.job_id = j.id and a.organization_id = j.organization_id and a.finished_at is null
       where j.state = 'running'
         and coalesce(a.lease_expires_at, a.started_at + ($1::bigint * interval '1 millisecond')) <= now()
       for update of j skip locked`,
      [leaseMs],
    );
    for (const row of abandoned.rows) {
      const jobId = String(row.id);
      const organizationId = String(row.organization_id);
      const updated = await client.query(
        `update creative_job j
         set state = 'submission_unknown', error_code = 'submission_unknown', updated_at = now()
         where j.id = $1 and j.organization_id = $2 and j.state = 'running'
           and exists (
             select 1 from creative_attempt a
             where a.id = $3 and a.organization_id = j.organization_id and a.finished_at is null
               and coalesce(a.lease_expires_at, a.started_at + ($4::bigint * interval '1 millisecond')) <= now()
           )
         returning j.id`,
        [jobId, organizationId, row.attempt_id, leaseMs],
      );
      if (!updated.rows[0]) continue;
      await client.query(
        `update creative_attempt
         set finished_at = now(), outcome = 'submission_unknown', error_code = 'lease_expired'
         where id = $1 and organization_id = $2 and finished_at is null
           and coalesce(lease_expires_at, started_at + ($3::bigint * interval '1 millisecond')) <= now()`,
        [row.attempt_id, organizationId, leaseMs],
      );
      await transition(client, jobId, organizationId, "running", "submission_unknown", "attempt_lease_expired");
      recovered.push(jobId);
    }
    await client.query("commit");
    return recovered;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function getCreativeJob(organizationId: string, jobId: string) {
  const result = await pool.query(
    `select * from creative_job where id = $1 and organization_id = $2`,
    [jobId, organizationId],
  );
  return result.rows[0] ? mapJob(result.rows[0]) : null;
}

export async function beginCreativeAttempt(organizationId: string, jobId: string) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const current = await client.query(
      `select state from creative_job where id = $1 and organization_id = $2 for update`,
      [jobId, organizationId],
    );
    const from = String(current.rows[0]?.state ?? "");
    if (from !== "reserved" && from !== "queued") {
      await client.query("commit");
      return null;
    }
    const updated = await client.query(
      `update creative_job set state = 'running', updated_at = now()
       where id = $1 and organization_id = $2 and state = $3
       returning *`,
      [jobId, organizationId, from],
    );
    if (!updated.rows[0]) {
      await client.query("commit");
      return null;
    }
    const attemptId = randomUUID();
    await client.query(
      `insert into creative_attempt (id, job_id, organization_id, lease_expires_at)
       values ($1,$2,$3, now() + ($4::bigint * interval '1 millisecond'))`,
      [attemptId, jobId, organizationId, CREATIVE_ATTEMPT_LEASE_MS],
    );
    await transition(client, jobId, organizationId, from, "running", "attempt_started");
    await client.query("commit");
    return { job: mapJob(updated.rows[0]), attemptId };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export type ProviderDiagnostic = {
  httpStatus: number | null;
  errorCode: string | null;
  reason: string | null;
  requestId: string | null;
};

export function sanitizeProviderDiagnostic(input: {
  httpStatus?: number | null;
  errorCode?: string | null;
  reason?: string | null;
  requestId?: string | null;
}): ProviderDiagnostic {
  const status = Number.isInteger(input.httpStatus) && (input.httpStatus as number) >= 100 && (input.httpStatus as number) <= 599
    ? input.httpStatus as number
    : null;
  const clean = (value: string | null | undefined, max: number) => {
    if (!value) return null;
    const text = value.replace(/[^A-Za-z0-9_.: -]/g, "").slice(0, max).trim();
    return text || null;
  };
  return {
    httpStatus: status,
    errorCode: clean(input.errorCode, 64),
    reason: clean(input.reason, 120),
    requestId: clean(input.requestId, 80),
  };
}

export async function recordCreativeSubmission(input: {
  organizationId: string;
  jobId: string;
  attemptId: string;
  providerJobId?: string | null;
  unknown?: boolean;
  diagnostic?: ProviderDiagnostic | null;
}) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const current = await client.query(
      `select state, provider_job_id from creative_job where id = $1 and organization_id = $2 for update`,
      [input.jobId, input.organizationId],
    );
    const state = String(current.rows[0]?.state ?? "");
    const attempt = await client.query(
      `select finished_at from creative_attempt where id = $1 and organization_id = $2 for update`,
      [input.attemptId, input.organizationId],
    );
    if (
      !attempt.rows[0]
      || attempt.rows[0].finished_at
      || state !== "running"
      || current.rows[0]?.provider_job_id
    ) {
      await client.query("commit");
      return { resubmitted: false };
    }
    if (input.unknown || !input.providerJobId) {
      const diagnostic = input.diagnostic ?? { httpStatus: null, errorCode: null, reason: null, requestId: null };
      const updated = await client.query(
        `update creative_job set state = 'submission_unknown', error_code = 'submission_unknown',
           provider_http_status = $3, provider_error_code = $4, provider_failure_reason = $5,
           provider_request_id = $6, updated_at = now()
         where id = $1 and organization_id = $2 and state = 'running'
         returning id`,
        [input.jobId, input.organizationId, diagnostic.httpStatus, diagnostic.errorCode, diagnostic.reason, diagnostic.requestId],
      );
      if (!updated.rows[0]) {
        await client.query("commit");
        return { resubmitted: false };
      }
      await client.query(
        `update creative_attempt set finished_at = now(), outcome = 'submission_unknown'
         where id = $1 and organization_id = $2 and finished_at is null`,
        [input.attemptId, input.organizationId],
      );
      await transition(client, input.jobId, input.organizationId, "running", "submission_unknown", "ambiguous_submission");
      await client.query("commit");
      return { resubmitted: false };
    }
    const accepted = await client.query(
      `update creative_job set state = 'provider_pending', provider_job_id = $3, updated_at = now()
       where id = $1 and organization_id = $2 and state = 'running' and provider_job_id is null
       returning id`,
      [input.jobId, input.organizationId, input.providerJobId],
    );
    if (!accepted.rows[0]) {
      await client.query("commit");
      return { resubmitted: false };
    }
    await client.query(
      `update creative_attempt set provider_job_id = $3, outcome = 'submitted'
       where id = $1 and organization_id = $2 and finished_at is null`,
      [input.attemptId, input.organizationId, input.providerJobId],
    );
    await transition(client, input.jobId, input.organizationId, "running", "provider_pending", "provider_accepted");
    await client.query("commit");
    return { resubmitted: true };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function settleCreativeReservation(input: {
  organizationId: string;
  jobId: string;
  settledMicroUnits: number;
}) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const updated = await client.query(
      `update creative_job set state = 'succeeded', settled_micro_units = $3, updated_at = now()
       where id = $1 and organization_id = $2 and state = 'provider_pending'
       returning id`,
      [input.jobId, input.organizationId, input.settledMicroUnits],
    );
    if (!updated.rows[0]) {
      await client.query("commit");
      return false;
    }
    await client.query(
      `update creative_usage_reservation
       set status = 'settled', settled_micro_units = $3, updated_at = now()
       where job_id = $1 and organization_id = $2 and status = 'reserved'`,
      [input.jobId, input.organizationId, input.settledMicroUnits],
    );
    await transition(client, input.jobId, input.organizationId, "provider_pending", "succeeded", "settled");
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function releaseCreativeReservation(organizationId: string, jobId: string) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const current = await client.query(
      `select state, provider_job_id from creative_job where id = $1 and organization_id = $2 for update`,
      [jobId, organizationId],
    );
    const state = String(current.rows[0]?.state ?? "");
    if (!current.rows[0] || current.rows[0].provider_job_id || state === "submission_unknown" || state === "provider_pending") {
      await client.query("commit");
      return false;
    }
    await client.query(
      `update creative_job set state = 'failed', error_code = 'confirmed_failure', updated_at = now()
       where id = $1 and organization_id = $2`,
      [jobId, organizationId],
    );
    await client.query(
      `update creative_usage_reservation set status = 'released', updated_at = now()
       where job_id = $1 and organization_id = $2 and status = 'reserved'`,
      [jobId, organizationId],
    );
    await transition(client, jobId, organizationId, state, "failed", "released");
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function countCreativeAttempts(organizationId: string, jobId: string) {
  const result = await pool.query(
    `select count(*)::int as attempts from creative_attempt where organization_id = $1 and job_id = $2`,
    [organizationId, jobId],
  );
  return Number(result.rows[0]?.attempts ?? 0);
}
