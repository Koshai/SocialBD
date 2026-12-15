CREATE TABLE IF NOT EXISTS "creative_entitlement" (
  "organization_id" text PRIMARY KEY NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "daily_job_limit" integer NOT NULL,
  "daily_micro_unit_limit" bigint NOT NULL,
  "currency" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "creative_job" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "kind" text NOT NULL CHECK ("kind" IN ('image', 'video')),
  "idempotency_key" text NOT NULL,
  "request_fingerprint" text NOT NULL,
  "state" text NOT NULL CHECK ("state" IN (
    'draft', 'reserved', 'queued', 'running', 'provider_pending', 'submission_unknown',
    'composing', 'succeeded', 'failed', 'cancelled'
  )),
  "quote_micro_units" bigint NOT NULL,
  "settled_micro_units" bigint,
  "currency" text NOT NULL,
  "input_json" jsonb NOT NULL,
  "provider" text,
  "provider_model" text,
  "provider_job_id" text,
  "enqueue_intent_at" timestamptz,
  "enqueued_at" timestamptz,
  "error_code" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "creative_job_org_idempotency"
  ON "creative_job" ("organization_id", "idempotency_key");

CREATE TABLE IF NOT EXISTS "creative_attempt" (
  "id" text PRIMARY KEY NOT NULL,
  "job_id" text NOT NULL REFERENCES "creative_job"("id") ON DELETE CASCADE,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "started_at" timestamptz NOT NULL DEFAULT now(),
  "finished_at" timestamptz,
  "provider_job_id" text,
  "outcome" text,
  "error_code" text
);

CREATE TABLE IF NOT EXISTS "creative_usage_reservation" (
  "id" text PRIMARY KEY NOT NULL,
  "job_id" text NOT NULL UNIQUE REFERENCES "creative_job"("id") ON DELETE CASCADE,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "status" text NOT NULL CHECK ("status" IN ('reserved', 'settled', 'released')),
  "quoted_micro_units" bigint NOT NULL,
  "settled_micro_units" bigint,
  "currency" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "creative_state_event" (
  "id" text PRIMARY KEY NOT NULL,
  "job_id" text NOT NULL REFERENCES "creative_job"("id") ON DELETE CASCADE,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "from_state" text,
  "to_state" text NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
