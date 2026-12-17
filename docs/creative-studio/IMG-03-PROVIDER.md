# IMG-03 provider note

Date: 2026-12-16.

The proposed image model is `gemini-nano-banana-2.1` at 1K. The real provider stays unbound. `imageProviderBinding` is true only when generation is enabled, the provider is `gemini`, the model id is exactly that pin, a server-side key is present, and `CREATIVE_IMAGE_PROVIDER_BOUND=true`. The worker still does not start creative consumers. Calls to any host other than `127.0.0.1` are refused unless that binding is set. This package does not set it.

Google Search grounding is not sent. Video jobs are not submitted by the image executor. A 1.91:1 brief is generated as 16:9 and recorded with crop policy `generate_16_9_then_crop_to_1_91`. The frame is rejected if it already has the 1.91 ratio.

The quote is 1120 image-output tokens at $30 per million, 1000 text-input tokens at $1.50 per million, and 280 image-input tokens per attached image at the same input rate. Settlement uses Gemini `usageMetadata`: text and image input at $1.50 per million, image output at $30 per million, and text plus `thoughtsTokenCount` at $7.50 per million. The request uses REST names `inlineData`, `mimeType`, `responseModalities`, and `imageConfig`. Prices, certifications, CTA text, and disclaimers stay on the job for local composition and are omitted from the provider prompt. Only the workspace owner can confirm a quote, and the quote is bound to that brief snapshot.

The form uses the existing dashboard buttons. This is not a Figma implementation.
