CREATE TABLE IF NOT EXISTS "creative_scene" (
  "id" text PRIMARY KEY NOT NULL,
  "job_id" text NOT NULL UNIQUE REFERENCES "creative_job"("id") ON DELETE CASCADE,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "storage_path" text NOT NULL,
  "mime_type" text NOT NULL,
  "width" integer NOT NULL,
  "height" integer NOT NULL,
  "provider_aspect" text NOT NULL,
  "crop_policy" text NOT NULL,
  "input_tokens" integer,
  "output_tokens" integer,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
