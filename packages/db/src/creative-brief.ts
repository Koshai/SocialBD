import { randomUUID } from "node:crypto";

import { pool } from "./db";
import { getBrandKit } from "./brand-kit";
import { isAllowedImageMimeType, parseCanonicalMediaPath } from "./media-storage";
import { getWorkspaceGalleryImage } from "./workspace-gallery";

const ASPECTS = new Set(["1:1", "4:5", "9:16", "1.91:1"]);
const STYLES = new Set(["clean", "bold", "lifestyle", "product"]);
const LANGUAGES = new Set(["en", "bn"]);
const MAX_NAME = 160;
const MAX_TEXT = 2000;

export class CreativeBriefNotFoundError extends Error {
  constructor(message = "Image was not found.") {
    super(message);
    this.name = "CreativeBriefNotFoundError";
  }
}

export class CreativeBriefValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CreativeBriefValidationError";
  }
}

export type CreativeBriefRecord = {
  id: string;
  organizationId: string;
  productName: string;
  description: string | null;
  facts: string | null;
  audience: string | null;
  offer: string | null;
  price: string | null;
  certifications: string | null;
  cta: string | null;
  disclaimer: string | null;
  effectiveCta: string | null;
  effectiveDisclaimer: string | null;
  language: "en" | "bn";
  aspectRatio: string;
  visualStyle: string;
  productGalleryImageId: string | null;
  referenceGalleryImageId: string | null;
};

type BriefInput = {
  organizationId: string;
  productName?: unknown;
  description?: unknown;
  facts?: unknown;
  audience?: unknown;
  offer?: unknown;
  price?: unknown;
  certifications?: unknown;
  cta?: unknown;
  disclaimer?: unknown;
  language?: unknown;
  aspectRatio?: unknown;
  visualStyle?: unknown;
  productGalleryImageId?: unknown;
  referenceGalleryImageId?: unknown;
};

function textOrNull(value: unknown, label: string, max: number) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new CreativeBriefValidationError(`${label} must be text.`);
  const text = value.trim();
  if (!text) return null;
  if (text.length > max) throw new CreativeBriefValidationError(`${label} is too long.`);
  return text;
}

function choice(value: unknown, allowed: Set<string>, label: string) {
  if (typeof value !== "string" || !allowed.has(value)) {
    throw new CreativeBriefValidationError(`${label} is not an allowed choice.`);
  }
  return value;
}

async function assertGalleryImage(organizationId: string, imageId: string | null, label: string) {
  if (!imageId) return;
  const image = await getWorkspaceGalleryImage(imageId, organizationId);
  if (!image) throw new CreativeBriefNotFoundError(`${label} was not found.`);
  if (!isAllowedImageMimeType(image.mediaMimeType)) {
    throw new CreativeBriefValidationError(`${label} must be a JPEG, PNG, GIF, or WebP image.`);
  }
  try {
    const parsed = parseCanonicalMediaPath(image.mediaPath);
    if (parsed.organizationId !== organizationId) throw new CreativeBriefNotFoundError();
  } catch (error) {
    if (error instanceof CreativeBriefNotFoundError) throw error;
    throw new CreativeBriefValidationError(`${label} path is not a stored workspace image.`);
  }
}

function mapBrief(row: Record<string, unknown>, kitCta: string | null, kitDisclaimer: string | null): CreativeBriefRecord {
  const cta = row.cta == null ? null : String(row.cta);
  const disclaimer = row.disclaimer == null ? null : String(row.disclaimer);
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    productName: String(row.product_name),
    description: row.description == null ? null : String(row.description),
    facts: row.facts == null ? null : String(row.facts),
    audience: row.audience == null ? null : String(row.audience),
    offer: row.offer == null ? null : String(row.offer),
    price: row.price == null ? null : String(row.price),
    certifications: row.certifications == null ? null : String(row.certifications),
    cta,
    disclaimer,
    effectiveCta: cta ?? kitCta,
    effectiveDisclaimer: disclaimer ?? kitDisclaimer,
    language: row.language === "bn" ? "bn" : "en",
    aspectRatio: String(row.aspect_ratio),
    visualStyle: String(row.visual_style),
    productGalleryImageId: row.product_gallery_image_id == null ? null : String(row.product_gallery_image_id),
    referenceGalleryImageId: row.reference_gallery_image_id == null ? null : String(row.reference_gallery_image_id),
  };
}

async function normalize(input: BriefInput) {
  const productName = textOrNull(input.productName, "Product name", MAX_NAME);
  if (!productName) throw new CreativeBriefValidationError("Product name is required.");
  const kit = await getBrandKit(input.organizationId);
  const cta = textOrNull(input.cta, "CTA", 280);
  const disclaimer = textOrNull(input.disclaimer, "Disclaimer", 280);
  const productGalleryImageId = typeof input.productGalleryImageId === "string" ? input.productGalleryImageId.trim() || null : null;
  const referenceGalleryImageId = typeof input.referenceGalleryImageId === "string" ? input.referenceGalleryImageId.trim() || null : null;
  await assertGalleryImage(input.organizationId, productGalleryImageId, "Product image");
  await assertGalleryImage(input.organizationId, referenceGalleryImageId, "Reference image");
  return {
    productName,
    description: textOrNull(input.description, "Description", MAX_TEXT),
    facts: textOrNull(input.facts, "Factual details", MAX_TEXT),
    audience: textOrNull(input.audience, "Audience", MAX_TEXT),
    offer: textOrNull(input.offer, "Offer", MAX_TEXT),
    price: textOrNull(input.price, "Price", 80),
    certifications: textOrNull(input.certifications, "Certifications", MAX_TEXT),
    cta: cta && cta !== kit.defaultCta ? cta : null,
    disclaimer: disclaimer && disclaimer !== kit.defaultDisclaimer ? disclaimer : null,
    language: choice(input.language ?? "en", LANGUAGES, "Language"),
    aspectRatio: choice(input.aspectRatio ?? "1:1", ASPECTS, "Aspect ratio"),
    visualStyle: choice(input.visualStyle ?? "clean", STYLES, "Visual style"),
    productGalleryImageId,
    referenceGalleryImageId,
    kitCta: kit.defaultCta,
    kitDisclaimer: kit.defaultDisclaimer,
  };
}

export async function listCreativeBriefs(organizationId: string) {
  const kit = await getBrandKit(organizationId);
  const result = await pool.query(
    `select * from creative_brief where organization_id = $1 order by updated_at desc`,
    [organizationId],
  );
  return result.rows.map((row) => mapBrief(row, kit.defaultCta, kit.defaultDisclaimer));
}

export async function getCreativeBrief(organizationId: string, id: string) {
  const kit = await getBrandKit(organizationId);
  const result = await pool.query(
    `select * from creative_brief where organization_id = $1 and id = $2`,
    [organizationId, id],
  );
  return result.rows[0] ? mapBrief(result.rows[0], kit.defaultCta, kit.defaultDisclaimer) : null;
}

export async function createCreativeBrief(input: BriefInput & { userId: string }) {
  const fields = await normalize(input);
  const id = randomUUID();
  const result = await pool.query(
    `insert into creative_brief (
       id, organization_id, created_by_user_id, product_name, description, facts, audience, offer,
       price, certifications, cta, disclaimer, language, aspect_ratio, visual_style,
       product_gallery_image_id, reference_gallery_image_id
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     returning *`,
    [
      id, input.organizationId, input.userId, fields.productName, fields.description, fields.facts,
      fields.audience, fields.offer, fields.price, fields.certifications, fields.cta, fields.disclaimer,
      fields.language, fields.aspectRatio, fields.visualStyle, fields.productGalleryImageId, fields.referenceGalleryImageId,
    ],
  );
  return mapBrief(result.rows[0] ?? {}, fields.kitCta, fields.kitDisclaimer);
}

export async function updateCreativeBrief(input: BriefInput & { id: string }) {
  const existing = await getCreativeBrief(input.organizationId, input.id);
  if (!existing) return null;
  const fields = await normalize(input);
  const result = await pool.query(
    `update creative_brief set
       product_name = $3, description = $4, facts = $5, audience = $6, offer = $7, price = $8,
       certifications = $9, cta = $10, disclaimer = $11, language = $12, aspect_ratio = $13,
       visual_style = $14, product_gallery_image_id = $15, reference_gallery_image_id = $16, updated_at = now()
     where id = $1 and organization_id = $2
     returning *`,
    [
      input.id, input.organizationId, fields.productName, fields.description, fields.facts, fields.audience,
      fields.offer, fields.price, fields.certifications, fields.cta, fields.disclaimer, fields.language,
      fields.aspectRatio, fields.visualStyle, fields.productGalleryImageId, fields.referenceGalleryImageId,
    ],
  );
  return result.rows[0] ? mapBrief(result.rows[0], fields.kitCta, fields.kitDisclaimer) : null;
}
