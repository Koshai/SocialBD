import {
  actualImageMicroUnits,
  assertGeneratedFrame,
  finishImageProviderResult,
  creativeImageReady,
  GEMINI_IMAGE_ENDPOINT,
  IMAGE_PROVIDER,
  loadImageJob,
  PINNED_IMAGE_MODEL,
  releaseUnsubmittedImageJob,
  readOrganizationMedia,
  getWorkspaceGalleryImage,
  removeUnassociatedMedia,
  storeGeneratedPng,
  type ImageRequest,
} from "@socialbd/db";

import { runCreativeSubmission } from "./creative-runner";

type Usage = {
  promptTokensDetails?: Array<{ modality?: string; tokenCount?: number }>;
  candidatesTokensDetails?: Array<{ modality?: string; tokenCount?: number }>;
  thoughtsTokenCount?: number;
};

type Stash =
  | { kind: "image"; png: Buffer; usage: Usage; responseId: string }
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
          return { unknown: true as const };
        }
        if (!response.ok) return { unknown: true as const };
        const payload = (await response.json()) as {
          responseId?: string;
          promptFeedback?: { blockReason?: string };
          usageMetadata?: Usage;
          candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> } }>;
        };
        const responseId = payload.responseId?.trim() ?? "";
        const usage = payload.usageMetadata;
        if (!responseId || !usage?.promptTokensDetails) return { unknown: true as const };
        if (payload.promptFeedback?.blockReason) {
          stash.set(input.jobId, { kind: "moderation", usage, responseId });
          return { providerJobId: responseId };
        }
        const encoded = payload.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
        if (!encoded?.data || encoded.mimeType !== "image/png" || !usage.candidatesTokensDetails) {
          return { unknown: true as const };
        }
        stash.set(input.jobId, {
          kind: "image",
          png: Buffer.from(encoded.data, "base64"),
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
      saved = await storeGeneratedPng({
        organizationId: input.organizationId,
        png: stored.png,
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
