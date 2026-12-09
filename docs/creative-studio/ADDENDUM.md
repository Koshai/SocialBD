# CS-00 addendum — providers and workflow integration

**Date:** 2026-12-07  
**Status:** Provisional evaluation. Not an accepted provider decision and not an implementation package.  
**Checked:** official Gemini API docs and terms. No paid call.

This addendum narrows `CS-00.md`, `PROVIDERS.md`, and `PACKAGES.md`. Those files remain the discovery record.

## Provider strategy

| Role | Selection | Rule |
| --- | --- | --- |
| Captions, ideas, AI Live Agent | Existing OpenAI chat (`apps/web/src/lib/openai-client.ts`, `apps/worker/src/openai-agent-reply.ts`) | Leave in place. Do not route this traffic through Gemini. Do not change the default chat model inside a Creative Studio package. |
| Image generation and editing | Preferred: Gemini Nano Banana 2.1, model id `gemini-nano-banana-2.1` | Scene and edit calls only. Logos, prices, and claim text still go through Sharp and SVG. |
| Generative video | Preferred: `gemini-omni-1.2-flash` | Current Gemini video API. Veo 3.1 preview ids stay retired. |
| Alternatives | GPT Image (`gpt-image-2.5` / `2.6` family) and Runway Dev (`gen4_turbo`, `gen4.5`) | Kept behind the same interfaces. Not the default. |
| Animated ads and final composite | FFmpeg | No video-model charge for still-based motion plus overlays. |
| Interfaces | Provider-neutral image and video ports in the worker | A package binds one adapter. UI and Ideas/Create Post call the job service, not a vendor SDK. |

### Nano Banana (image), official as of this check

Gemini’s image guide uses “Nano Banana” for the native image family. The recommended current id is `gemini-nano-banana-2.1` (stable, Interactions API in the guide). It accepts text, image, video, and PDF and returns image and text. Search grounding is a separate metered feature and is off in the proposed adapter.

Related ids, not the default:

| Id | Docs | Paid list price (standard) |
| --- | --- | --- |
| `gemini-nano-banana-2.1` | Primary efficient model. 1K image = 1120 output tokens. | Input $1.50 / 1M tokens. Image output $30 / 1M, so **$0.0336 per 1K image**, **$0.0504 per 2K**, **$0.113 per 4K**. Text/thinking output $7.50 / 1M. Batch image output $15 / 1M. |
| `gemini-3.1-flash-lite-image` | Nano Banana 2 Lite. Docs say it is the wrong tool for many reference images or multi-turn edits. | Input $0.25 / 1M. About **$0.0336 per 1K image**. |
| `gemini-3.1-flash-image` | Previous Nano Banana 2. New work should use 2.1. | Image output $60 / 1M, about **$0.067 per 1K image**. |
| `gemini-3-pro-image` | Nano Banana Pro. Higher fidelity, not the cost default. | Confirm on the pricing page in IMG-03 if the owner upgrades. Not priced again here. |
| `gemini-2.5-flash-image` | Original Nano Banana. **Deprecated. Shutdown 2027-03-15.** | Do not adopt. |

Free tier for Nano Banana 2.1 is **not available**. Paid tier: “Used to improve our products” is **No**. Unpaid Gemini API and AI Studio **do** use submitted content to improve Google products. Customer advertising prompts and product photos must use a billed Cloud project only.

### Video

`gemini-omni-1.2-flash` remains the supported Gemini video model (about **$0.07/s at 720p**, **$0.104/s at 1080p**). `gemini-omni-1.1-flash` routes to 1.2. OpenAI Sora and Veo 3.1 preview ids stay unavailable. Runway list prices are unchanged ($0.05/s Turbo, $0.12/s Gen-4.5).

### Rights and region

Gemini API Additional Terms (effective 2026-03-23):

- Professional or business use, not a consumer product surface. Users of the API must be 18 or older. API clients must not be directed at people under 18.
- Google does not claim ownership of generated content and may generate similar output for others.
- The developer may call the API, and expose it to end users, only from an [available region](https://aistudio.google.com/docs/available-regions). **Bangladesh is on that list.** Mainland China, Hong Kong, and Macau are not.
- End users in the EEA, Switzerland, or the UK may be served only through Paid Services.

OpenAI and Runway commercial terms are still owner-accepted contracts before either alternative is enabled. SynthID on Google video is unchanged: the product must not offer watermark removal.

## Workflow integration

Three entry points, one job service, one set of preview and picker components.

| Entry | Route today | Behavior to add later |
| --- | --- | --- |
| Ideas | `/dashboard/ideas` (`ideas-workspace.tsx`) | From an existing idea, start an image or video job with the idea text as the brief seed. The idea row stays. Generated media links back to the idea. |
| Create Post | `/dashboard/composer` (`composer-form.tsx`) | Generate or pick AI media on the open draft. Caption, selected accounts, schedule, and approval state remain on the post. Media attach is the same field the composer already stores. |
| Creative Studio | New dashboard destination | Create, revise, and list jobs that were not started from an idea or a post. Save still lands in the workspace gallery. |

Rules:

- The gallery (`workspace-gallery.ts` and its image table) gains links to jobs. It stays the library. Video files wait for VID-05 and do not appear as composer images before that package is accepted.
- Video generation (VID-03), video storage (VID-05), and social video publishing (VID-06) are separate acceptances. Shipping one does not ship the others.
- The first package that changes Ideas or Create Post writes characterization tests for the current page and sees them pass before the edit. Later packages rerun those tests (D14).
- New frontend components wait for an approved Figma node (D9). Pixel comparison uses that node. D13’s one-pixel figure stays a proposed calibration until the first approved comparison.
- One package at a time. No redesign of unrelated screens and no dependency upgrades.

## What is still an owner decision

The preferred ids above are the CS-00 recommendation. They become the build default only when the owner accepts them. IMG-03 and VID-03 stay unapproved.
