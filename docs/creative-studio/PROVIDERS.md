# CS-00 provider evaluation

Checked 2026-12-07. No API key was used. Retired routes are listed so a later package does not call them.

**Addendum:** `ADDENDUM.md` is the preferred binding. OpenAI chat stays for captions, ideas, and the Live Agent. New image work prefers Gemini `gemini-nano-banana-2.1`. New generative video prefers `gemini-omni-1.2-flash`. GPT Image and Runway stay alternatives. Interfaces stay provider-neutral. Composition stays Sharp, SVG, and FFmpeg.

## Image

**Endpoint to use:** `POST https://api.openai.com/v1/images/generations` and the documented edits route when a later package needs a masked edit. Model must be an explicit current id. Docs on that date listed `gpt-image-1.5`, `gpt-image-2` (snapshot `gpt-image-2-2026-04-21`), `gpt-image-2.5-sunburst` (snapshot `gpt-image-2.5-sunburst-2026-09-08`), `gpt-image-2.5-flare`, `gpt-image-2.6-sunburst`, `gpt-image-2.6-flare`, and `chatgpt-image-latest`.

**Do not call:** `gpt-image-1` (shut down 2026-10-23). Do not start new work on `dall-e-2` or `dall-e-3`.

**Price (standard, per 1M tokens, image models 2 through 2.6):** text input $5, cached text $1.25, image input $8, cached image $2, image output $30. Batch image output $15. Source: OpenAI API pricing. A QueueOra quote must be computed from the requested size and quality in IMG-03 and stored before the call. This discovery does not invent a per-image dollar figure for the 2.5 or 2.6 models.

**Data handling:** prompts and reference images leave the workspace and are sent to OpenAI. The adapter must not send access tokens, unrelated gallery files, or private post captions. Organization verification on the OpenAI account may be required; that was true for earlier image models and must be re-checked when the key is enabled.

**Product fidelity:** provider text inside an image is not deterministic. Prices, Bangla claims, and logos are composited locally after the provider returns a scene.

## Video

### OpenAI Sora — retired

`POST /v1/videos` and models `sora-2` / `sora-2-pro` were shut down on 2026-09-24. OpenAI's guide says there is no one-to-one replacement. **Not a candidate.**

### Google

Gemini API docs say Veo 3.1 preview ids (`veo-3.1-generate-preview` and the fast and lite preview ids) were shut down on 2026-10-22. The documented successor on the Gemini API is `gemini-omni-1.2-flash`: text, image, and video in; up to 15 seconds; native audio; up to 6 reference images; Interactions API for edits. `gemini-omni-1.1-flash` routes to 1.2 and is billed as 1.2.

**Price (paid tier, pricing page):** input $1.50 / 1M tokens; video output $12 / 1M for Omni 1.2 Flash. The same page equates 720p to about $0.07 per second (~$0.70 for 10 seconds, ~$1.04 for 15 seconds), 1080p about $0.104 per second, 4K about $0.209 per second. Free tier: not available. Paid tier: "Used to improve our products" is **No**. Output is watermarked with SynthID.

Enterprise "GA Veo" is named by Google as another migration path. It was not priced in this pass. It is not selected.

### Runway Dev

Docs: `gen4.5` at 12 credits per second and `gen4_turbo` at 5 credits per second, with 1 credit = $0.01. Gen-4.5 is text-to-video and image-to-video. Gen-4 Turbo is the fast image-to-video model. A 10-second Gen-4.5 clip is $1.20 before tax. App-plan credits do not pay for Dev calls.

Runway's developer docs also broker other labs' models. Using those would be a different provider decision. CS-00 does not select them.

### Deterministic path (no video model)

FFmpeg (system binary, not an npm framework) can animate stills and burn subtitles, logos, and a licensed audio file. That is the default Video Studio path until the owner picks Omni or Runway.

## Remotion

Remotion is a React video framework. It is justified only if overlays must be React components that cannot be expressed as SVG plus FFmpeg. CS-00 does not justify it. Adding it would be a new framework and needs an accepted decision.

## Credentials

Image and video provider secrets stay in server environment variables, same rule as `OPENAI_API_KEY`. They are not written to client components, URLs, or logs. A second vendor key is not added until that provider's package is approved.
