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
  actualImageMicroUnits,
  confirmImageGeneration,
  createCreativeBrief,
  estimateImageGeneration,
  imageAspectPlan,
  loadImageJob,
  normalizeGeminiUsage,
  quoteImageMicroUnits,
  saveOrganizationMedia,
  scenePrompt,
  updateCreativeBrief,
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
    expect(actualImageMicroUnits({
      promptTokensDetails: [
        { modality: "TEXT", tokenCount: 1000 },
        { modality: "IMAGE", tokenCount: 280 },
      ],
      candidatesTokensDetails: [
        { modality: "IMAGE", tokenCount: 1120 },
        { modality: "TEXT", tokenCount: 10 },
      ],
      thoughtsTokenCount: 20,
    })).toBe(35745);
    expect(normalizeGeminiUsage({
      promptTokenCount: 10,
      candidatesTokenCount: 1120,
      thoughtsTokenCount: 4,
    })).toMatchObject({
      promptTokensDetails: [{ modality: "TEXT", tokenCount: 10 }],
      candidatesTokensDetails: [{ modality: "IMAGE", tokenCount: 1120 }],
      thoughtsTokenCount: 4,
    });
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
    }).ready).toBe(true);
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
          usageMetadata: {
            promptTokenCount: 1280,
            candidatesTokenCount: 1130,
            thoughtsTokenCount: 20,
            totalTokenCount: 2430,
            promptTokensDetails: [
              { modality: "TEXT", tokenCount: 1000 },
              { modality: "IMAGE", tokenCount: 280 },
            ],
            candidatesTokensDetails: [
              { modality: "IMAGE", tokenCount: 1120 },
              { modality: "TEXT", tokenCount: 10 },
            ],
          },
          candidates: [{
            content: { role: "model", parts: [{ inlineData: { mimeType: "image/png", data: frame } }] },
            finishReason: "STOP",
          }],
        }));
      });
    });
    const quoted = await estimateImageGeneration("cs01-org-a", brief.id);
    const first = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-owner-a",
      role: "owner",
      idempotencyKey: `img03-${brief.id}`,
      quoteMicroUnits: quoted.quoteMicroUnits,
      quoteId: quoted.quoteId,
    });
    const replay = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-owner-a",
      role: "owner",
      idempotencyKey: `img03-${brief.id}`,
      quoteMicroUnits: quoted.quoteMicroUnits,
      quoteId: quoted.quoteId,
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
    const config = bodies[0].generationConfig as { responseModalities: string[]; imageConfig: { aspectRatio: string; imageSize: string } };
    expect(config.responseModalities).toEqual(["TEXT", "IMAGE"]);
    expect(config.imageConfig).toEqual({ aspectRatio: "16:9", imageSize: "1K" });
    const parts = (bodies[0].contents as Array<{ parts: Array<Record<string, unknown>> }>)[0].parts;
    expect(parts.some((part) => (part.inlineData as { mimeType?: string } | undefined)?.mimeType === "image/png")).toBe(true);
    expect(JSON.stringify(bodies[0])).not.toContain("inline_data");
    const settled = await pool.query(`select settled_micro_units from creative_usage_reservation where job_id = $1`, [first.job.id]);
    expect(String(settled.rows[0]?.settled_micro_units)).toBe("35745");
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
    const missingQuote = await estimateImageGeneration("cs01-org-a", brief.id);
    const missing = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-owner-a",
      role: "owner",
      idempotencyKey: randomUUID(),
      quoteMicroUnits: missingQuote.quoteMicroUnits,
      quoteId: missingQuote.quoteId,
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: missing.job.id,
      apiKey: null,
      endpoint: "http://127.0.0.1:9/unused",
    });
    expect(String((await loadImageJob("cs01-org-a", missing.job.id))?.job.state)).toBe("failed");

    const unknownQuote = await estimateImageGeneration("cs01-org-a", brief.id);
    const unknown = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-owner-a",
      role: "owner",
      idempotencyKey: randomUUID(),
      quoteMicroUnits: unknownQuote.quoteMicroUnits,
      quoteId: unknownQuote.quoteId,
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
        usageMetadata: {
          promptTokenCount: 40,
          candidatesTokenCount: 0,
          thoughtsTokenCount: 0,
          promptTokensDetails: [{ modality: "TEXT", tokenCount: 40 }],
          candidatesTokensDetails: [],
        },
      }));
    });
    const blockedQuote = await estimateImageGeneration("cs01-org-a", brief.id);
    const blocked = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-owner-a",
      role: "owner",
      idempotencyKey: randomUUID(),
      quoteMicroUnits: blockedQuote.quoteMicroUnits,
      quoteId: blockedQuote.quoteId,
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

  it("does not reserve when a member confirms or the quoted snapshot changed", async () => {
    const bytes = await png(16, 16);
    const saved = await saveOrganizationMedia({ organizationId: "cs01-org-a", buffer: bytes, mimeType: "image/png" });
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(
      `insert into workspace_gallery_image (
         id, organization_id, uploaded_by_user_id, name, category, media_path, media_mime_type, created_at
       ) values ('img03-gallery-auth', 'cs01-org-a', 'cs01-user-owner-a', 'IMG03 auth', 'product', $1, 'image/png', now())
       on conflict (id) do update set media_path = excluded.media_path`,
      [saved.relativePath],
    );
    const brief = await createCreativeBrief({
      organizationId: "cs01-org-a",
      userId: "cs01-user-owner-a",
      productName: "মধু",
      price: "৳ ১৫০০",
      aspectRatio: "1:1",
      language: "bn",
      visualStyle: "clean",
      productGalleryImageId: "img03-gallery-auth",
    });
    const quote = await estimateImageGeneration("cs01-org-a", brief.id);
    const memberKey = randomUUID();
    await expect(confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-member-a",
      role: "member",
      idempotencyKey: memberKey,
      quoteMicroUnits: quote.quoteMicroUnits,
      quoteId: quote.quoteId,
    })).rejects.toMatchObject({ status: 403 });
    await updateCreativeBrief({
      id: brief.id,
      organizationId: "cs01-org-a",
      productName: "Changed honey",
      price: "৳ ১৫০০",
      aspectRatio: "1:1",
      language: "bn",
      visualStyle: "clean",
      productGalleryImageId: "img03-gallery-auth",
    });
    const staleKey = randomUUID();
    await expect(confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-owner-a",
      role: "owner",
      idempotencyKey: staleKey,
      quoteMicroUnits: quote.quoteMicroUnits,
      quoteId: quote.quoteId,
    })).rejects.toMatchObject({ status: 409 });
    const jobs = await pool.query(
      `select count(*)::int as n from creative_job where idempotency_key = any($1::text[])`,
      [[memberKey, staleKey]],
    );
    expect(jobs.rows[0]?.n).toBe(0);
    await pool.end();
  });

  it("records a provider HTTP failure without a second submission", async () => {
    const bytes = await png(16, 16);
    const saved = await saveOrganizationMedia({ organizationId: "cs01-org-a", buffer: bytes, mimeType: "image/png" });
    const pool = new Pool({ connectionString: env.DATABASE_URL });
    await pool.query(
      `insert into workspace_gallery_image (
         id, organization_id, uploaded_by_user_id, name, category, media_path, media_mime_type, created_at
       ) values ('img03-gallery-http', 'cs01-org-a', 'cs01-user-owner-a', 'IMG03 http', 'product', $1, 'image/png', now())
       on conflict (id) do update set media_path = excluded.media_path`,
      [saved.relativePath],
    );
    const brief = await createCreativeBrief({
      organizationId: "cs01-org-a",
      userId: "cs01-user-owner-a",
      productName: "মধু",
      aspectRatio: "1:1",
      language: "en",
      visualStyle: "clean",
      productGalleryImageId: "img03-gallery-http",
    });
    let calls = 0;
    const server = await listen((_request, response) => {
      calls += 1;
      response.writeHead(404, { "content-type": "application/json", "x-goog-request-id": "req-404" });
      response.end(JSON.stringify({ error: { status: "NOT_FOUND" } }));
    });
    const quote = await estimateImageGeneration("cs01-org-a", brief.id);
    const created = await confirmImageGeneration({
      organizationId: "cs01-org-a",
      briefId: brief.id,
      userId: "cs01-user-owner-a",
      role: "owner",
      idempotencyKey: randomUUID(),
      quoteMicroUnits: quote.quoteMicroUnits,
      quoteId: quote.quoteId,
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: created.job.id,
      apiKey: "stub-key",
      endpoint: server.url,
    });
    await executeImageGeneration({
      organizationId: "cs01-org-a",
      jobId: created.job.id,
      apiKey: "stub-key",
      endpoint: server.url,
    });
    await server.close();
    expect(calls).toBe(1);
    const row = await pool.query(
      `select state, error_code, provider_http_status, provider_error_code, provider_failure_reason, provider_request_id, r.status
       from creative_job j join creative_usage_reservation r on r.job_id = j.id where j.id = $1`,
      [created.job.id],
    );
    expect(row.rows[0]).toMatchObject({
      state: "submission_unknown",
      error_code: "submission_unknown",
      provider_http_status: 404,
      provider_error_code: "NOT_FOUND",
      provider_failure_reason: "provider_http",
      provider_request_id: "req-404",
      status: "reserved",
    });
    await pool.end();
  });
});
