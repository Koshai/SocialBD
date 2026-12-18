import { loadImageJob, usdFromMicro } from "@socialbd/db";
import { NextResponse } from "next/server";

import { requireBrandKitReader } from "@/lib/brand-kit-auth";

type RouteContext = { params: Promise<{ jobId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const reader = await requireBrandKitReader();
  if (reader instanceof NextResponse) return reader;
  const { jobId } = await context.params;
  const loaded = await loadImageJob(reader.organizationId, jobId);
  if (!loaded) return NextResponse.json({ error: "Job was not found." }, { status: 404 });
  const scene = loaded.scene;
  return NextResponse.json({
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
    scene: scene
      ? {
          previewUrl: `/api/media/${scene.storage_path}`,
          width: scene.width,
          height: scene.height,
          cropPolicy: String(scene.crop_policy),
        }
      : null,
  });
}
