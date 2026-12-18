import {
  actualImageMicroUnits,
  assertGeneratedFrame,
  finishImageProviderResult,
  creativeImageReady,
  GEMINI_IMAGE_ENDPOINT,
  IMAGE_PROVIDER,
  loadImageJob,
  normalizeGeminiUsage,
  PINNED_IMAGE_MODEL,
  sanitizeProviderDiagnostic,
  releaseUnsubmittedImageJob,
  readOrganizationMedia,
  getWorkspaceGalleryImage,
  removeUnassociatedMedia,
  storeGeneratedImage,
  type ImageRequest,
} from "@socialbd/db";

import { runCreativeSubmission } from "./creative-runner";

type Usage = {
  promptTokensDetails?: Array<{ modality?: string; tokenCount?: number }>;
  candidatesTokensDetails?: Array<{ modality?: string; tokenCount?: number }>;
  thoughtsTokenCount?: number;
};

type Stash =
  | { kind: "image"; png: Buffer; mimeType: string; usage: Usage; responseId: string }
  | { kind: "moderation"; usage: Usage; responseId: string };

const stash = new Map<string, Stash>();

export function imageProviderBinding(env: NodeJS.ProcessEnv) {
  const ready = creativeImageReady(env);
  return { bound: ready.ready, message: ready.message };
}

export function geminiImageEndpoint(env: NodeJS.ProcessEnv) {
  if (env.QUEUEORA_CS01 === "1") {
    const stub = env.GEMINI_IMAGE_STUB_URL?.trim();
    if (stub) {
      const url = new URL(stub);
      if (url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port === "3011") return url;
    }
  }
  return new URL(GEMINI_IMAGE_ENDPOINT);
}

function loopbackEndpoint(endpoint: string, bound: boolean) {
  const url = new URL(endpoint);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Provider endpoint is not allowed.");
  }
  if (!bound && url.hostname !== "127.0.0.1") {
    throw new Error("Real image provider is not bound.");
  }
  return url;
}

export async function executeImageGeneration(input: {
  organizationId: string;
  jobId: string;
  apiKey: string | null;
  endpoint: string;
  bound?: boolean;
}) {
  const loaded = await loadImageJob(input.organizationId, input.jobId);
  if (!loaded || String(loaded.job.kind) !== "image") return { called: false as const };
  const state = String(loaded.job.state);
  if (state !== "reserved" && state !== "queued") return { called: false as const };
  if (String(loaded.job.provider_model) !== PINNED_IMAGE_MODEL) return { called: false as const };
  if (!input.apiKey) {
    await releaseUnsubmittedImageJob(input.organizationId, input.jobId);
    return { called: false as const, released: true as const };
  }
  const endpoint = loopbackEndpoint(input.endpoint, input.bound === true);
  const request = loaded.job.input_json as ImageRequest;
  let called = false;
  const submission = await runCreativeSubmission({
    organizationId: input.organizationId,
    jobId: input.jobId,
    provider: {
      async submit() {
        called = true;
        if (endpoint.hostname === "generativelanguage.googleapis.com") {
          try {
            const metadata = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${PINNED_IMAGE_MODEL}`, {
              headers: { "x-goog-api-key": input.apiKey ?? "" },
            });
            if (!metadata.ok) {
              return {
                unknown: true as const,
                diagnostic: sanitizeProviderDiagnostic({
                  httpStatus: metadata.status,
                  errorCode: "model_unavailable",
                  reason: "model_metadata",
                }),
              };
            }
          } catch {
            return {
              unknown: true as const,
              diagnostic: sanitizeProviderDiagnostic({ reason: "model_metadata_transport" }),
            };
          }
        }
        const parts: Array<Record<string, unknown>> = [{ text: request.prompt }];
        for (const imageId of [request.productGalleryImageId, request.referenceGalleryImageId]) {
          if (!imageId) continue;
          const image = await getWorkspaceGalleryImage(imageId, input.organizationId);
          if (!image) throw new Error("image_missing");
          const bytes = await readOrganizationMedia(image.mediaPath);
          parts.push({ inlineData: { mimeType: image.mediaMimeType, data: bytes.toString("base64") } });
        }
        const body = {
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            imageConfig: { aspectRatio: request.providerAspect, imageSize: "1K" },
          },
        };
        let response: Response;
        try {
          response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-goog-api-key": input.apiKey ?? "",
            },
            body: JSON.stringify(body),
          });
        } catch {
          return {
            unknown: true as const,
            diagnostic: sanitizeProviderDiagnostic({ reason: "transport_error" }),
          };
        }
        const requestId = response.headers.get("x-goog-request-id") ?? response.headers.get("x-request-id");
        if (!response.ok) {
          let errorCode: string | null = null;
          try {
            const failure = await response.json() as { error?: { status?: string } };
            errorCode = failure.error?.status ?? null;
          } catch {
            errorCode = null;
          }
          return {
            unknown: true as const,
            diagnostic: sanitizeProviderDiagnostic({
              httpStatus: response.status,
              errorCode,
              reason: "provider_http",
              requestId,
            }),
          };
        }
        const payload = (await response.json()) as {
          responseId?: string;
          promptFeedback?: { blockReason?: string };
          usageMetadata?: Usage & { promptTokenCount?: number; candidatesTokenCount?: number };
          candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> } }>;
        };
        const responseId = payload.responseId?.trim() || requestId || "";
        const usage = normalizeGeminiUsage(payload.usageMetadata);
        if (!responseId || !usage) {
          return {
            unknown: true as const,
            diagnostic: sanitizeProviderDiagnostic({
              httpStatus: response.status,
              reason: usage ? "missing_request_id" : "missing_usage",
              requestId: responseId || requestId,
            }),
          };
        }
        if (payload.promptFeedback?.blockReason) {
          stash.set(input.jobId, { kind: "moderation", usage, responseId });
          return { providerJobId: responseId };
        }
        const encoded = payload.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
        const mimeType = encoded?.mimeType ?? "";
        if (!encoded?.data || !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(mimeType) || !usage.candidatesTokensDetails) {
          return {
            unknown: true as const,
            diagnostic: sanitizeProviderDiagnostic({
              httpStatus: response.status,
              errorCode: mimeType || "missing_image",
              reason: encoded?.data ? "unsupported_mime" : "missing_image",
              requestId: responseId,
            }),
          };
        }
        stash.set(input.jobId, {
          kind: "image",
          png: Buffer.from(encoded.data, "base64"),
          mimeType,
          usage,
          responseId,
        });
        return { providerJobId: responseId };
      },
    },
  });
  try {
    if (!submission.submitted) return { called, submitted: false as const };
    const stored = stash.get(input.jobId);
    if (!stored) return { called, submitted: true as const };
    const settledMicroUnits = actualImageMicroUnits(stored.usage);
    const inputTokens = (stored.usage.promptTokensDetails ?? []).reduce((sum, row) => sum + Number(row.tokenCount ?? 0), 0);
    const outputTokens = (stored.usage.candidatesTokensDetails ?? []).reduce((sum, row) => sum + Number(row.tokenCount ?? 0), 0);
    if (stored.kind === "moderation") {
      await finishImageProviderResult({
        organizationId: input.organizationId,
        jobId: input.jobId,
        outcome: "rejected",
        errorCode: "moderation",
        settledMicroUnits,
      });
      return { called, submitted: true as const, moderation: true as const };
    }
    let saved: { relativePath: string; mimeType: string; width: number; height: number } | null = null;
    try {
      saved = await storeGeneratedImage({
        organizationId: input.organizationId,
        bytes: stored.png,
        mimeType: stored.kind === "image" ? stored.mimeType : "image/png",
        providerAspect: request.providerAspect,
      });
      const finished = await finishImageProviderResult({
        organizationId: input.organizationId,
        jobId: input.jobId,
        outcome: "succeeded",
        settledMicroUnits,
        scene: {
          storagePath: saved.relativePath,
          mimeType: saved.mimeType,
          width: saved.width,
          height: saved.height,
          providerAspect: request.providerAspect,
          cropPolicy: request.cropPolicy,
          inputTokens,
          outputTokens,
        },
      });
      if (!finished) await removeUnassociatedMedia(saved.relativePath, input.organizationId);
      return { called, submitted: true as const, storagePath: finished ? saved.relativePath : null };
    } catch (error) {
      if (saved) await removeUnassociatedMedia(saved.relativePath, input.organizationId);
      await finishImageProviderResult({
        organizationId: input.organizationId,
        jobId: input.jobId,
        outcome: "rejected",
        errorCode: "invalid_output",
        settledMicroUnits,
      });
      return { called, submitted: true as const, invalid: true as const };
    }
  } finally {
    stash.delete(input.jobId);
  }
}
