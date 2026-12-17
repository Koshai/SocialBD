import { createRequire } from "node:module";
import http from "node:http";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { creativeConsumersReady } from "../../apps/worker/src/creative-runner";
import { executeImageGeneration, imageProviderBinding } from "../../apps/worker/src/gemini-image";
import {
  ImageGenerationError,
  assertPinnedImageModel,
  confirmImageGeneration,
  createCreativeBrief,
  imageAspectPlan,
  loadImageJob,
  quoteImageMicroUnits,
  saveOrganizationMedia,
  scenePrompt,
} from "../../packages/db/src/index";
import { acceptanceEnv, assertAcceptanceEnv } from "../harness/acceptance-env.mjs";

const { Pool } = createRequire(path.resolve("packages/db/package.json"))("pg");
const sharp = createRequire(path.resolve("packages/db/package.json"))("sharp");
const env = acceptanceEnv();
assertAcceptanceEnv(env);

async function png(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: { r: 20, g: 80, b: 40 } } }).png().toBuffer();
}

function listen(handler: http.RequestListener) {
  const server = http.createServer(handler);
  return new Promise<{ url: string; close: () => Promise<void> }>((resolve) => {
    server.listen(3011, "127.0.0.1", () => {
      resolve({
        url: "http://127.0.0.1:3011/generate",
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

describe("image generation adapter", () => {
  it("rejects unsupported formats before a reservation and keeps claims out of the prompt", () => {
    expect(() => imageAspectPlan("3:2")).toThrow(ImageGenerationError);
    expect(imageAspectPlan("1.91:1")).toEqual({
      providerAspect: "16:9",
      cropPolicy: "generate_16_9_then_crop_to_1_91",
    });
    expect(() => assertPinnedImageModel("gemini-2.5-flash-image")).toThrow(ImageGenerationError);
    expect(quoteImageMicroUnits(1)).toBe(35520);
    const prompt = scenePrompt({
      productName: "মধু",
      description: "Mustard-flower honey.",
      facts: null,
      audience: null,
      offer: null,
      language: "bn",
      visualStyle: "product",
    });
    expect(prompt).toContain("মধু");
    expect(prompt).not.toContain("৳ ১৫০০");
    expect(creativeConsumersReady({
      CREATIVE_GENERATION_ENABLED: "true",
      CREATIVE_PROVIDER: "gemini",
      CREATIVE_IMAGE_PROVIDER_BOUND: "true",
      CREATIVE_IMAGE_MODEL: "gemini-nano-banana-2.1",
      GEMINI_API_KEY: "server-key",
    }).ready).toBe(false);
    expect(imageProviderBinding({
      CREATIVE_GENERATION_ENABLED: "true",
      CREATIVE_PROVIDER: "gemini",
      CREATIVE_IMAGE_PROVIDER_BOUND: "true",
      CREATIVE_IMAGE_MODEL: "gemini-nano-banana-2.1",
      GEMINI_API_KEY: "server-key",
    }).bound).toBe(true);
  });

  it("stores one stub scene, records usage, and does not submit twice", async () => {
    const bytes = await png(32, 18);
    const saved = await saveOrganizationMedia({ organizationId: "cs01-org-a", buffer: bytes, mimeType: "image/png" });
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(
      `insert into workspace_gallery_image (
         id, organization_id, uploaded_by_user_id, name, category, media_path, media_mime_type, created_at
       ) values ('img03-gallery-a', 'cs01-org-a', 'cs01-user-member-a', 'IMG03', 'product', $1, 'image/png', now())
       on conflict (id) do update set media_path = excluded.media_path`,
      [saved.relativePath],
    );
    await pool.query(
      `insert into creative_entitlement (organization_id, daily_job_limit, daily_micro_unit_limit, currency)
       values ('cs01-org-a', 200, 50000000, 'USD')
       on conflict (organization_id) do update set daily_job_limit = 200, daily_micro_unit_limit = 50000000`,
    );
    const brief = await createCreativeBrief({
      organizationId: "cs01-org-a",
      userId: "cs01-user-member-a",
      productName: "মধু",
      description: "Mustard-flower honey.",
      price: "৳ ১৫০০",
      certifications: "ISO nothing",
      language: "bn",
      aspectRatio: "1.91:1",
      visualStyle: "product",
      productGalleryImageId: "img03-gallery-a",
    });
    const bodies: Array<Record<string, unknown>> = [];
    const frame = (await png(32, 18)).toString("base64");
    const server = await listen((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      request.on("end", () => {
        bodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({
          responseId: "stub-response-1",
          usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 1120 },
          candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: frame } }] } }],
        }));
      });
    });
    const first = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-member-a",
      idempotencyKey: `img03-${brief.id}`,
      quoteMicroUnits: 35520,
    });
    const replay = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-member-a",
      idempotencyKey: `img03-${brief.id}`,
      quoteMicroUnits: 35520,
    });
    expect(replay.job.id).toBe(first.job.id);
    expect(replay.replay).toBe(true);
    await expect(executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: first.job.id,
      apiKey: "stub-key",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/models:generateContent",
    })).rejects.toThrow(/not bound/);
    const done = await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: first.job.id,
      apiKey: "stub-key",
      endpoint: server.url,
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: first.job.id,
      apiKey: "stub-key",
      endpoint: server.url,
    });
    await server.close();
    expect(done).toMatchObject({ storagePath: expect.stringContaining("cs01-org-a/") });
    expect(bodies).toHaveLength(1);
    expect(JSON.stringify(bodies[0])).not.toContain("৳ ১৫০০");
    expect(JSON.stringify(bodies[0])).not.toContain("ISO nothing");
    expect(JSON.stringify(bodies[0])).not.toContain("tools");
    const config = bodies[0].generationConfig as { imageConfig: { aspectRatio: string } };
    expect(config.imageConfig.aspectRatio).toBe("16:9");
    const stored = await loadImageJob("cs01-org-a", first.job.id);
    expect(String(stored?.job.state)).toBe("succeeded");
    expect(String(stored?.scene.crop_policy)).toBe("generate_16_9_then_crop_to_1_91");
    expect(String(stored?.scene.storage_path).startsWith("cs01-org-a/")).toBe(true);
    expect(await loadImageJob("cs01-org-b", first.job.id)).toBeNull();
    await pool.end();
  });

  it("releases a missing key, keeps an unknown submission, and settles moderation", async () => {
    const bytes = await png(16, 16);
    const saved = await saveOrganizationMedia({ organizationId: "cs01-org-a", buffer: bytes, mimeType: "image/png" });
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(
      `insert into workspace_gallery_image (
         id, organization_id, uploaded_by_user_id, name, category, media_path, media_mime_type, created_at
       ) values ('img03-gallery-a', 'cs01-org-a', 'cs01-user-member-a', 'IMG03', 'product', $1, 'image/png', now())
       on conflict (id) do update set media_path = excluded.media_path`,
      [saved.relativePath],
    );
    const brief = await createCreativeBrief({
      organizationId: "cs01-org-a",
      userId: "cs01-user-member-a",
      productName: "মধু",
      aspectRatio: "1:1",
      language: "en",
      visualStyle: "clean",
      productGalleryImageId: "img03-gallery-a",
    });
    const missing = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-member-a",
      idempotencyKey: randomUUID(),
      quoteMicroUnits: quoteImageMicroUnits(1),
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: missing.job.id,
      apiKey: null,
      endpoint: "http://127.0.0.1:9/unused",
    });
    expect(String((await loadImageJob("cs01-org-a", missing.job.id))?.job.state)).toBe("failed");

    const unknown = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-member-a",
      idempotencyKey: randomUUID(),
      quoteMicroUnits: quoteImageMicroUnits(1),
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: unknown.job.id,
      apiKey: "stub-key",
      endpoint: "http://127.0.0.1:9/closed",
    });
    const again = await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: unknown.job.id,
      apiKey: "stub-key",
      endpoint: "http://127.0.0.1:9/closed",
    });
    expect(again).toEqual({ called: false });
    expect(String((await loadImageJob("cs01-org-a", unknown.job.id))?.job.state)).toBe("submission_unknown");

    let calls = 0;
    const server = await listen((_request, response) => {
      calls += 1;
      response.end(JSON.stringify({
        responseId: "stub-moderation",
        promptFeedback: { blockReason: "SAFETY" },
        usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 0 },
      }));
    });
    const blocked = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-member-a",
      idempotencyKey: randomUUID(),
      quoteMicroUnits: quoteImageMicroUnits(1),
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: blocked.job.id,
      apiKey: "stub-key",
      endpoint: server.url,
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: blocked.job.id,
      apiKey: "stub-key",
      endpoint: server.url,
    });
    await server.close();
    expect(calls).toBe(1);
    const row = await pool.query(
      `select j.state, j.error_code, r.status from creative_job j
       join creative_usage_reservation r on r.job_id = j.id
       where j.id = $1`,
      [blocked.job.id],
    );
    expect(row.rows[0]).toMatchObject({ state: "failed", error_code: "moderation", status: "settled" });
    await pool.end();
  });
});
