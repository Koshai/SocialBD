import { isAllowedImageMimeType, parseCanonicalMediaPath } from "./media-storage";
import { getWorkspaceGalleryImage } from "./workspace-gallery";
import { pool } from "./db";

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const MAX_TEXT = 280;
const MAX_PHRASES = 50;
const MAX_PHRASE = 80;

export class BrandKitNotFoundError extends Error {
  constructor(message = "Logo was not found.") {
    super(message);
    this.name = "BrandKitNotFoundError";
  }
}

export class BrandKitValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BrandKitValidationError";
  }
}

export type BrandKitRecord = {
  organizationId: string;
  logoGalleryImageId: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  defaultCta: string | null;
  defaultDisclaimer: string | null;
  prohibitedPhrases: string[];
};

function emptyKit(organizationId: string): BrandKitRecord {
  return {
    organizationId,
    logoGalleryImageId: null,
    primaryColor: null,
    secondaryColor: null,
    accentColor: null,
    defaultCta: null,
    defaultDisclaimer: null,
    prohibitedPhrases: [],
  };
}

function optionalText(value: unknown, label: string) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new BrandKitValidationError(`${label} must be text.`);
  const text = value.trim();
  if (!text) return null;
  if (text.length > MAX_TEXT) throw new BrandKitValidationError(`${label} is too long.`);
  return text;
}

function optionalColor(value: unknown, label: string) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !COLOR.test(value)) {
    throw new BrandKitValidationError(`${label} must be a #RRGGBB color.`);
  }
  return value.toLowerCase();
}

function phrasesOf(value: unknown) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new BrandKitValidationError("Prohibited phrases must be a list.");
  if (value.length > MAX_PHRASES) throw new BrandKitValidationError("Too many prohibited phrases.");
  const phrases: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") throw new BrandKitValidationError("Each prohibited phrase must be text.");
    const phrase = item.trim();
    if (!phrase || phrase.length > MAX_PHRASE) {
      throw new BrandKitValidationError("A prohibited phrase is empty or too long.");
    }
    if (!phrases.includes(phrase)) phrases.push(phrase);
  }
  return phrases;
}

function mapKit(row: Record<string, unknown>): BrandKitRecord {
  const phrases = Array.isArray(row.prohibited_phrases) ? row.prohibited_phrases : [];
  return {
    organizationId: String(row.organization_id),
    logoGalleryImageId: row.logo_gallery_image_id == null ? null : String(row.logo_gallery_image_id),
    primaryColor: row.primary_color == null ? null : String(row.primary_color),
    secondaryColor: row.secondary_color == null ? null : String(row.secondary_color),
    accentColor: row.accent_color == null ? null : String(row.accent_color),
    defaultCta: row.default_cta == null ? null : String(row.default_cta),
    defaultDisclaimer: row.default_disclaimer == null ? null : String(row.default_disclaimer),
    prohibitedPhrases: phrases.filter((item): item is string => typeof item === "string"),
  };
}

export async function getBrandKit(organizationId: string) {
  const result = await pool.query(`select * from brand_kit where organization_id = $1`, [organizationId]);
  return result.rows[0] ? mapKit(result.rows[0]) : emptyKit(organizationId);
}

async function assertLogo(organizationId: string, logoGalleryImageId: string | null) {
  if (!logoGalleryImageId) return;
  const image = await getWorkspaceGalleryImage(logoGalleryImageId, organizationId);
  if (!image) throw new BrandKitNotFoundError();
  if (!isAllowedImageMimeType(image.mediaMimeType)) {
    throw new BrandKitValidationError("Logo must be a JPEG, PNG, GIF, or WebP image.");
  }
  let parsed: { organizationId: string };
  try {
    parsed = parseCanonicalMediaPath(image.mediaPath);
  } catch {
    throw new BrandKitValidationError("Logo path is not a stored workspace image.");
  }
  if (parsed.organizationId !== organizationId) {
    throw new BrandKitNotFoundError();
  }
}

export async function updateBrandKit(input: {
  organizationId: string;
  logoGalleryImageId?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
  defaultCta?: string | null;
  defaultDisclaimer?: string | null;
  prohibitedPhrases?: unknown;
}) {
  const logoGalleryImageId = input.logoGalleryImageId?.trim() || null;
  await assertLogo(input.organizationId, logoGalleryImageId);
  const primaryColor = optionalColor(input.primaryColor, "Primary color");
  const secondaryColor = optionalColor(input.secondaryColor, "Secondary color");
  const accentColor = optionalColor(input.accentColor, "Accent color");
  const defaultCta = optionalText(input.defaultCta, "Default CTA");
  const defaultDisclaimer = optionalText(input.defaultDisclaimer, "Disclaimer");
  const prohibitedPhrases = phrasesOf(input.prohibitedPhrases);
  const result = await pool.query(
    `insert into brand_kit (
       organization_id, logo_gallery_image_id, primary_color, secondary_color, accent_color,
       default_cta, default_disclaimer, prohibited_phrases, updated_at
     ) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb, now())
     on conflict (organization_id) do update set
       logo_gallery_image_id = excluded.logo_gallery_image_id,
       primary_color = excluded.primary_color,
       secondary_color = excluded.secondary_color,
       accent_color = excluded.accent_color,
       default_cta = excluded.default_cta,
       default_disclaimer = excluded.default_disclaimer,
       prohibited_phrases = excluded.prohibited_phrases,
       updated_at = now()
     returning *`,
    [
      input.organizationId,
      logoGalleryImageId,
      primaryColor,
      secondaryColor,
      accentColor,
      defaultCta,
      defaultDisclaimer,
      JSON.stringify(prohibitedPhrases),
    ],
  );
  return mapKit(result.rows[0] ?? {});
}
