ALTER TABLE "creative_job" ADD COLUMN IF NOT EXISTS "provider_http_status" integer;
ALTER TABLE "creative_job" ADD COLUMN IF NOT EXISTS "provider_error_code" text;
ALTER TABLE "creative_job" ADD COLUMN IF NOT EXISTS "provider_failure_reason" text;
ALTER TABLE "creative_job" ADD COLUMN IF NOT EXISTS "provider_request_id" text;
