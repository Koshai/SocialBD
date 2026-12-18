import { createHash, randomUUID } from "node:crypto";

import { pool } from "./db";
import { getCreativeBrief } from "./creative-brief";
import {
  createGenerationJob,
  releaseCreativeReservation,
  type CreativeJobRow,
} from "./creative-generation";
import { validateImageBytes } from "./image-bytes";
import { readOrganizationMedia, saveOrganizationMedia } from "./media-storage";
import { getWorkspaceGalleryImage } from "./workspace-gallery";

export const PINNED_IMAGE_MODEL = "gemini-nano-banana-2.1";
export const IMAGE_RESOLUTION = "1K";
export const IMAGE_PROVIDER = "gemini";
export const GEMINI_IMAGE_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent";
export const IMAGE_TRIAL_SUBMISSIONS = 5;
export const IMAGE_TRIAL_BUDGET_MICRO = 1_000_000;

export function usdFromMicro(micro: string | number | null | undefined) {
  if (micro == null || micro === "") return null;
  const amount = Number(micro) / 1_000_000;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(amount);
}

export function creativeImageReady(env: NodeJS.ProcessEnv) {
  if (env.CREATIVE_GENERATION_ENABLED !== "true") {
    return { ready: false as const, message: "Creative generation is disabled." };
  }
  const provider = env.CREATIVE_PROVIDER?.trim();
  if (!provider) {
    return { ready: false as const, message: "Creative provider is unavailable. Creative consumers were not started." };
  }
  const approved = provider === IMAGE_PROVIDER
    && env.CREATIVE_IMAGE_PROVIDER_BOUND === "true"
    && env.CREATIVE_IMAGE_MODEL === PINNED_IMAGE_MODEL
    && Boolean(env.GEMINI_API_KEY?.trim());
  if (!approved) {
    return { ready: false as const, message: "Creative image provider is not approved." };
  }
  return { ready: true as const, message: "Creative image consumer is approved." };
}

const RETIRED_IMAGE_MODELS = new Set([
  "gemini-2.5-flash-image",
  "gemini-3.1-flash-image",
  "gemini-3.1-flash-lite-image",
  "gemini-3-pro-image",
]);

const OUTPUT_TOKENS_1K = 1120;
const OUTPUT_MICRO_PER_TOKEN = 30;
const INPUT_MICRO_PER_TOKEN_X10 = 15;
const TEXT_INPUT_TOKENS = 1000;
const IMAGE_INPUT_TOKENS = 280;

export class ImageGenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ImageGenerationError";
  }
}

export function assertPinnedImageModel(model: string) {
  if (RETIRED_IMAGE_MODELS.has(model) || model !== PINNED_IMAGE_MODEL) {
    throw new ImageGenerationError("Image model is not the pinned model.", 400);
  }
}

export function imageAspectPlan(aspectRatio: string) {
  if (aspectRatio === "1:1" || aspectRatio === "4:5" || aspectRatio === "9:16") {
    return { providerAspect: aspectRatio, cropPolicy: "native" as const };
  }
  if (aspectRatio === "1.91:1") {
    return { providerAspect: "16:9", cropPolicy: "generate_16_9_then_crop_to_1_91" as const };
  }
  throw new ImageGenerationError("Aspect ratio is not supported.", 400);
}

export function quoteImageMicroUnits(imageCount: number) {
  const output = OUTPUT_TOKENS_1K * OUTPUT_MICRO_PER_TOKEN;
  const text = (TEXT_INPUT_TOKENS * INPUT_MICRO_PER_TOKEN_X10) / 10;
  const images = (imageCount * IMAGE_INPUT_TOKENS * INPUT_MICRO_PER_TOKEN_X10) / 10;
  return output + text + images;
}

export function scenePrompt(input: {
  productName: string;
  description: string | null;
  facts: string | null;
  audience: string | null;
  offer: string | null;
  language: string;
  visualStyle: string;
}) {
  const lines = [
    "Create a photographic advertising scene with no rendered text, logos, prices, badges, certifications, or watermarks.",
    "Those elements are composed locally and must not appear in the image.",
    `Language of the scene direction: ${input.language}.`,
    `Visual style: ${input.visualStyle}.`,
    `Product: ${input.productName}.`,
  ];
  if (input.description) lines.push(`Description: ${input.description}`);
  if (input.facts) lines.push(`Facts: ${input.facts}`);
  if (input.audience) lines.push(`Audience: ${input.audience}`);
  if (input.offer) lines.push(`Offer: ${input.offer}`);
  return lines.join("\n");
}

function ratioOf(aspect: string) {
  if (aspect === "1:1") return 1;
  if (aspect === "4:5") return 4 / 5;
  if (aspect === "9:16") return 9 / 16;
  if (aspect === "16:9") return 16 / 9;
  throw new ImageGenerationError("Provider aspect is not supported.", 400);
}

export function assertGeneratedFrame(input: { width: number; height: number; providerAspect: string }) {
  const expected = ratioOf(input.providerAspect);
  const actual = input.width / input.height;
  if (Math.abs(actual - expected) / expected > 0.02) {
    throw new ImageGenerationError("Generated frame does not match the requested aspect.", 422);
  }
  if (input.providerAspect === "16:9" && Math.abs(actual - 1.91) / 1.91 <= 0.02) {
    throw new ImageGenerationError("1.91:1 was distorted instead of generated as 16:9.", 422);
  }
}

export type ImageRequest = {
  briefId: string;
  model: string;
  resolution: string;
  aspectRatio: string;
  providerAspect: string;
  cropPolicy: string;
  prompt: string;
  productGalleryImageId: string | null;
  referenceGalleryImageId: string | null;
  composition: {
    price: string | null;
    certifications: string | null;
    cta: string | null;
    disclaimer: string | null;
  };
};

async function ownedImage(organizationId: string, imageId: string | null) {
  if (!imageId) return null;
  const image = await getWorkspaceGalleryImage(imageId, organizationId);
  if (!image) throw new ImageGenerationError("Image was not found.", 404);
  const bytes = await readOrganizationMedia(image.mediaPath);
  const validated = await validateImageBytes(bytes, image.mediaMimeType);
  return {
    id: image.id,
    mimeType: validated.mimeType,
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}

export function quoteFingerprint(snapshot: Record<string, unknown>) {
  return createHash("sha256").update(canonical(snapshot)).digest("hex");
}

export async function estimateImageGeneration(organizationId: string, briefId: string) {
  const brief = await getCreativeBrief(organizationId, briefId);
  if (!brief) throw new ImageGenerationError("Brief was not found.", 404);
  assertPinnedImageModel(PINNED_IMAGE_MODEL);
  const plan = imageAspectPlan(brief.aspectRatio);
  const product = await ownedImage(organizationId, brief.productGalleryImageId);
  const reference = await ownedImage(organizationId, brief.referenceGalleryImageId);
  const prompt = scenePrompt(brief);
  const quoteMicroUnits = quoteImageMicroUnits((product ? 1 : 0) + (reference ? 1 : 0));
  const snapshot = {
    briefId: brief.id,
    productName: brief.productName,
    description: brief.description,
    facts: brief.facts,
    audience: brief.audience,
    offer: brief.offer,
    price: brief.price,
    certifications: brief.certifications,
    cta: brief.effectiveCta,
    disclaimer: brief.effectiveDisclaimer,
    language: brief.language,
    aspectRatio: brief.aspectRatio,
    visualStyle: brief.visualStyle,
    prompt,
    productGalleryImageId: product?.id ?? null,
    productSha256: product?.sha256 ?? null,
    referenceGalleryImageId: reference?.id ?? null,
    referenceSha256: reference?.sha256 ?? null,
    model: PINNED_IMAGE_MODEL,
    resolution: IMAGE_RESOLUTION,
    providerAspect: plan.providerAspect,
    cropPolicy: plan.cropPolicy,
    quoteMicroUnits,
  };
  const request: ImageRequest = {
    briefId: brief.id,
    model: PINNED_IMAGE_MODEL,
    resolution: IMAGE_RESOLUTION,
    aspectRatio: brief.aspectRatio,
    providerAspect: plan.providerAspect,
    cropPolicy: plan.cropPolicy,
    prompt,
    productGalleryImageId: product?.id ?? null,
    referenceGalleryImageId: reference?.id ?? null,
    composition: {
      price: brief.price,
      certifications: brief.certifications,
      cta: brief.effectiveCta,
      disclaimer: brief.effectiveDisclaimer,
    },
  };
  return {
    request,
    quoteMicroUnits,
    quoteId: quoteFingerprint(snapshot),
    currency: "USD",
  };
}

export async function confirmImageGeneration(input: {
  organizationId: string;
  briefId: string;
  userId: string;
  role: string;
  idempotencyKey: string;
  quoteMicroUnits: number;
  quoteId: string;
}) {
  if (input.role !== "owner") {
    throw new ImageGenerationError("Only the workspace owner can confirm image generation.", 403);
  }
  const estimate = await estimateImageGeneration(input.organizationId, input.briefId);
  if (
    !Number.isInteger(input.quoteMicroUnits)
    || input.quoteMicroUnits !== estimate.quoteMicroUnits
    || input.quoteId !== estimate.quoteId
  ) {
    throw new ImageGenerationError("Quote does not match the brief snapshot.", 409);
  }
  const created = await createGenerationJob({
    organizationId: input.organizationId,
    kind: "image",
    idempotencyKey: input.idempotencyKey,
    request: estimate.request,
    quoteMicroUnits: estimate.quoteMicroUnits,
    currency: estimate.currency,
    provider: IMAGE_PROVIDER,
    providerModel: PINNED_IMAGE_MODEL,
  });
  return { ...created, request: estimate.request };
}

export async function latestImageJob(organizationId: string, briefId: string) {
  const result = await pool.query(
    `select id from creative_job
     where organization_id = $1 and kind = 'image' and input_json->>'briefId' = $2
     order by created_at desc limit 1`,
    [organizationId, briefId],
  );
  const id = result.rows[0]?.id;
  return id ? loadImageJob(organizationId, String(id)) : null;
}

export async function loadImageJob(organizationId: string, jobId: string) {
  const result = await pool.query(
    `select * from creative_job where id = $1 and organization_id = $2`,
    [jobId, organizationId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const scene = await pool.query(
    `select * from creative_scene where job_id = $1 and organization_id = $2`,
    [jobId, organizationId],
  );
  return { job: row, scene: scene.rows[0] ?? null };
}

export async function releaseUnsubmittedImageJob(organizationId: string, jobId: string) {
  return releaseCreativeReservation(organizationId, jobId);
}

export async function finishImageProviderResult(input: {
  organizationId: string;
  jobId: string;
  outcome: "succeeded" | "rejected";
  errorCode?: string;
  settledMicroUnits: number;
  scene?: {
    storagePath: string;
    mimeType: string;
    width: number;
    height: number;
    providerAspect: string;
    cropPolicy: string;
    inputTokens: number;
    outputTokens: number;
  };
}) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const current = await client.query(
      `select state, provider_job_id, input_json from creative_job where id = $1 and organization_id = $2 for update`,
      [input.jobId, input.organizationId],
    );
    if (!current.rows[0]?.provider_job_id || String(current.rows[0].state) !== "provider_pending") {
      await client.query("commit");
      return false;
    }
    const next = input.outcome === "succeeded" ? "succeeded" : "failed";
    const updated = await client.query(
      `update creative_job
       set state = $3, error_code = $4, settled_micro_units = $5, updated_at = now()
       where id = $1 and organization_id = $2 and state = 'provider_pending'
       returning id`,
      [input.jobId, input.organizationId, next, input.errorCode ?? null, input.settledMicroUnits],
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
    if (input.outcome === "succeeded" && input.scene) {
      await client.query(
        `insert into creative_scene (
           id, job_id, organization_id, storage_path, mime_type, width, height,
           provider_aspect, crop_policy, input_tokens, output_tokens
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          randomUUID(),
          input.jobId,
          input.organizationId,
          input.scene.storagePath,
          input.scene.mimeType,
          input.scene.width,
          input.scene.height,
          input.scene.providerAspect,
          input.scene.cropPolicy,
          input.scene.inputTokens,
          input.scene.outputTokens,
        ],
      );
    }
    await client.query(
      `update creative_attempt set finished_at = now(), outcome = $3
       where job_id = $1 and organization_id = $2 and finished_at is null`,
      [input.jobId, input.organizationId, input.outcome],
    );
    await client.query(
      `insert into creative_state_event (id, job_id, organization_id, from_state, to_state, reason)
       values ($1,$2,$3,'provider_pending',$4,$5)`,
      [randomUUID(), input.jobId, input.organizationId, next, input.outcome === "succeeded" ? "scene_stored" : "provider_rejected"],
    );
    await client.query("commit");
    return true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

const GENERATED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export function normalizeGeminiUsage(raw: {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  promptTokensDetails?: GeminiTokenDetail[];
  candidatesTokensDetails?: GeminiTokenDetail[];
} | null | undefined) {
  if (!raw) return null;
  const promptTokensDetails = raw.promptTokensDetails?.length
    ? raw.promptTokensDetails
    : raw.promptTokenCount == null
      ? null
      : [{ modality: "TEXT", tokenCount: raw.promptTokenCount }];
  if (!promptTokensDetails) return null;
  const candidatesTokensDetails = raw.candidatesTokensDetails?.length
    ? raw.candidatesTokensDetails
    : raw.candidatesTokenCount == null
      ? []
      : [{ modality: "IMAGE", tokenCount: raw.candidatesTokenCount }];
  return {
    promptTokensDetails,
    candidatesTokensDetails,
    thoughtsTokenCount: raw.thoughtsTokenCount,
  };
}

export async function storeGeneratedImage(input: {
  organizationId: string;
  bytes: Buffer;
  mimeType: string;
  providerAspect: string;
}) {
  if (!GENERATED_MIME.has(input.mimeType)) {
    throw new ImageGenerationError("Generated image type is not supported.", 422);
  }
  const validated = await validateImageBytes(input.bytes, input.mimeType);
  assertGeneratedFrame({
    width: validated.width,
    height: validated.height,
    providerAspect: input.providerAspect,
  });
  const saved = await saveOrganizationMedia({
    organizationId: input.organizationId,
    buffer: input.bytes,
    mimeType: input.mimeType,
  });
  return { ...saved, width: validated.width, height: validated.height };
}

export type GeminiTokenDetail = { modality?: string; tokenCount?: number };

function tokensFor(details: GeminiTokenDetail[] | undefined, modality: string) {
  return (details ?? []).reduce((sum, row) => sum + (row.modality === modality ? Number(row.tokenCount ?? 0) : 0), 0);
}

/** Text and image input are $1.50 / 1M. Image output is $30 / 1M. Text and thinking output are $7.50 / 1M. */
export function actualImageMicroUnits(usage: {
  promptTokensDetails?: GeminiTokenDetail[];
  candidatesTokensDetails?: GeminiTokenDetail[];
  thoughtsTokenCount?: number;
}) {
  const input = tokensFor(usage.promptTokensDetails, "TEXT") + tokensFor(usage.promptTokensDetails, "IMAGE");
  const textOut = tokensFor(usage.candidatesTokensDetails, "TEXT");
  const imageOut = tokensFor(usage.candidatesTokensDetails, "IMAGE");
  const thinking = Number(usage.thoughtsTokenCount ?? 0);
  return Math.round(
    (input * INPUT_MICRO_PER_TOKEN_X10) / 10
    + (textOut * 75) / 10
    + imageOut * OUTPUT_MICRO_PER_TOKEN
    + (thinking * 75) / 10,
  );
}

export type { CreativeJobRow };
