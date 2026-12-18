import sharp from "sharp";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  if (process.env.QUEUEORA_CS01 !== "1") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const body = await request.json();
  const aspect = body?.generationConfig?.imageConfig?.aspectRatio;
  const width = aspect === "9:16" ? 18 : 32;
  const height = aspect === "16:9" ? 18 : aspect === "4:5" ? 40 : aspect === "9:16" ? 32 : 32;
  const png = await sharp({
    create: { width, height, channels: 3, background: { r: 20, g: 80, b: 40 } },
  }).png().toBuffer();
  return NextResponse.json({
    responseId: "stub-live-1",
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
      content: { role: "model", parts: [{ inlineData: { mimeType: "image/png", data: png.toString("base64") } }] },
      finishReason: "STOP",
    }],
  });
}
