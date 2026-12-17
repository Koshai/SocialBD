CREATE TABLE IF NOT EXISTS "creative_brief" (
  "id" text PRIMARY KEY NOT NULL,
  "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "created_by_user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "product_name" text NOT NULL,
  "description" text,
  "facts" text,
  "audience" text,
  "offer" text,
  "price" text,
  "certifications" text,
  "cta" text,
  "disclaimer" text,
  "language" text NOT NULL CHECK ("language" IN ('en', 'bn')),
  "aspect_ratio" text NOT NULL CHECK ("aspect_ratio" IN ('1:1', '4:5', '9:16', '1.91:1')),
  "visual_style" text NOT NULL CHECK ("visual_style" IN ('clean', 'bold', 'lifestyle', 'product')),
  "product_gallery_image_id" text REFERENCES "workspace_gallery_image"("id") ON DELETE SET NULL,
  "reference_gallery_image_id" text REFERENCES "workspace_gallery_image"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "creative_brief_org_updated_idx"
  ON "creative_brief" ("organization_id", "updated_at" DESC);
