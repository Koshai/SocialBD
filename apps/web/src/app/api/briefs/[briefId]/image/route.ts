import { confirmImageGeneration, estimateImageGeneration, ImageGenerationError } from "@socialbd/db";
import { NextResponse } from "next/server";

import { requireBrandKitReader } from "@/lib/brand-kit-auth";

type RouteContext = { params: Promise<{ briefId: string }> };

function imageError(error: unknown) {
  if (error instanceof ImageGenerationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  throw error;
}

export async function POST(_request: Request, context: RouteContext) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const { briefId } = await context.params;
  try {
    const estimate = await estimateImageGeneration(reader.organizationId, briefId);
    return NextResponse.json({
      model: estimate.request.model,
      resolution: estimate.request.resolution,
      quoteMicroUnits: estimate.quoteMicroUnits,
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
  const { briefId } = await context.params;
  const body = await request.json();
  try {
    const result = await confirmImageGeneration({
      organizationId: reader.organizationId,
      briefId,
      userId: reader.userId,
      idempotencyKey: String(body.idempotencyKey ?? ""),
      quoteMicroUnits: Number(body.quoteMicroUnits),
    });
    return NextResponse.json({
      job: { id: result.job.id, state: result.job.state, quoteMicroUnits: result.job.quoteMicroUnits },
      replay: result.replay,
    });
  } catch (error) {
    return imageError(error);
  }
}
