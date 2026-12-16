CREATE TABLE IF NOT EXISTS "brand_kit" (
  "organization_id" text PRIMARY KEY NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "logo_gallery_image_id" text REFERENCES "workspace_gallery_image"("id") ON DELETE SET NULL,
  "primary_color" text,
  "secondary_color" text,
  "accent_color" text,
  "default_cta" text,
  "default_disclaimer" text,
  "prohibited_phrases" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
