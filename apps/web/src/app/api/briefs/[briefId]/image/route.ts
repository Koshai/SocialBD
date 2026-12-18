import { confirmImageGeneration, creativeImageReady, estimateImageGeneration, ImageGenerationError, latestImageJob, markCreativeJobQueued, usdFromMicro } from "@socialbd/db";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { NextResponse } from "next/server";

import { requireBrandKitReader } from "@/lib/brand-kit-auth";

type RouteContext = { params: Promise<{ briefId: string }> };

function imageError(error: unknown) {
  if (error instanceof ImageGenerationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  throw error;
}

function ownerOnly(reader: { role: string }) {
  if (reader.role === "owner") return null;
  return NextResponse.json({ error: "Only the workspace owner can confirm image generation." }, { status: 403 });
}

function generationDisabled() {
  const ready = creativeImageReady(process.env);
  if (ready.ready) return null;
  return NextResponse.json({ error: "Image generation is disabled." }, { status: 403 });
}

function presentJob(loaded: NonNullable<Awaited<ReturnType<typeof latestImageJob>>>) {
  return {
    job: {
      id: String(loaded.job.id),
      state: String(loaded.job.state),
      errorCode: loaded.job.error_code == null ? null : String(loaded.job.error_code),
      providerHttpStatus: loaded.job.provider_http_status == null ? null : Number(loaded.job.provider_http_status),
      providerErrorCode: loaded.job.provider_error_code == null ? null : String(loaded.job.provider_error_code),
      providerFailureReason: loaded.job.provider_failure_reason == null ? null : String(loaded.job.provider_failure_reason),
      providerRequestId: loaded.job.provider_request_id == null ? null : String(loaded.job.provider_request_id),
      estimatedUsd: usdFromMicro(String(loaded.job.quote_micro_units)),
      actualUsd: usdFromMicro(loaded.job.settled_micro_units == null ? null : String(loaded.job.settled_micro_units)),
    },
    scene: loaded.scene
      ? { previewUrl: `/api/media/${loaded.scene.storage_path}`, width: loaded.scene.width, height: loaded.scene.height }
      : null,
  };
}

async function enqueueImageJob(organizationId: string, jobId: string) {
  const connection = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", { maxRetriesPerRequest: null });
  const queue = new Queue("creative-image", { connection });
  try {
    await queue.add("image", { organizationId, jobId }, { jobId, removeOnComplete: false, removeOnFail: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists|job id/i.test(message)) throw error;
  } finally {
    await queue.close();
    await connection.quit();
  }
  await markCreativeJobQueued(organizationId, jobId);
}

export async function GET(_request: Request, context: RouteContext) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const { briefId } = await context.params;
  const loaded = await latestImageJob(reader.organizationId, briefId);
  return NextResponse.json(loaded ? presentJob(loaded) : { job: null, scene: null });
}

export async function POST(_request: Request, context: RouteContext) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const denied = ownerOnly(reader) ?? generationDisabled();
  if (denied) return denied;
  const { briefId } = await context.params;
  try {
    const estimate = await estimateImageGeneration(reader.organizationId, briefId);
    return NextResponse.json({
      model: estimate.request.model,
      resolution: estimate.request.resolution,
      quoteMicroUnits: estimate.quoteMicroUnits,
      estimatedUsd: usdFromMicro(estimate.quoteMicroUnits),
      quoteId: estimate.quoteId,
      currency: estimate.currency,
      providerAspect: estimate.request.providerAspect,
      cropPolicy: estimate.request.cropPolicy,
      bound: false,
    });
  } catch (error) {
    return imageError(error);
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const denied = ownerOnly(reader) ?? generationDisabled();
  if (denied) return denied;
  const { briefId } = await context.params;
  const body = await request.json();
  try {
    const result = await confirmImageGeneration({
      organizationId: reader.organizationId,
      briefId,
      userId: reader.userId,
      role: reader.role,
      idempotencyKey: String(body.idempotencyKey ?? ""),
      quoteMicroUnits: Number(body.quoteMicroUnits),
      quoteId: String(body.quoteId ?? ""),
    });
    await enqueueImageJob(reader.organizationId, result.job.id);
    return NextResponse.json({
      job: {
        id: result.job.id,
        state: "queued",
        estimatedUsd: usdFromMicro(result.job.quoteMicroUnits),
      },
      replay: result.replay,
    });
  } catch (error) {
    return imageError(error);
  }
}
