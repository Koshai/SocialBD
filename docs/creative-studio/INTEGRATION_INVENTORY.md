# CS-00 integration inventory

Source inspection on `b0fcb45529b0ed2cb7643faa4a08f59f074df13b`. Status is **implemented, unverified** (D4). Nothing here authorizes a change.

## Reuse unchanged

| Area | Evidence | Reuse |
| --- | --- | --- |
| Workspace gate | `requireActiveOrganization` in `apps/web/src/lib/dashboard-session.ts` checks session, active organization id, and membership. | Every new Creative Studio route and API calls this or the same membership check on the server. |
| Organization-scoped queries | Gallery, posts, and ideas take `organizationId` from that session (R1: no automated cross-tenant test). | Same pattern. Do not trust a client-supplied organization id. |
| Caption and idea language | `apps/web/src/app/api/ai/caption/route.ts`, `openai-caption.ts`, `openai-ideas.ts`, chat via `openai-client.ts` (`/v1/chat/completions`, default model `gpt-4o-mini`). | Copy generation can follow this shape. Do not send image or video bytes through the chat helper. |
| Plan display shell | `plan-limits.ts`, `plan-usage-card.tsx`. | The usage card layout can show a future quota. The limit function itself only counts connected accounts. |
| Composer draft entry | `composer-form.tsx`, post create APIs, preview `post-preview.tsx`. | "Send to composer" lands in the existing draft flow. |
| Approvals | `approvals/approvals-panel.tsx`. | Human approval before publish stays on the existing post, not a new publish path. |
| Tokens and primitives | `packages/ui/src/styles/tokens.css`, button, card, logo. | New screens use these. They are not a certified Figma system (D9). |
| Queue runtime | BullMQ and ioredis in `apps/worker/src/index.ts`. Valkey or Redis URL `REDIS_URL`. | New queue names on the same connection. |
| Sharp | Already imported by `apps/web/src/lib/gallery-import.ts` (cover resize to 1080 PNG). | Compositor may use Sharp. That use is an extension, not a new library, and still needs its package approval. |

## Reuse only with an approved extension

| Area | Today | Extension |
| --- | --- | --- |
| OpenAI client | Chat completions only. Key from `OPENAI_API_KEY`. | Image adapter, pinned image model, separate timeout and usage. Not the Sora videos API. |
| AI Live Agent | `apps/worker/src/openai-agent-reply.ts`, inbox queue. Images are base64 inputs to chat. | Do not share the agent prompt or inbox job with Creative Studio. |
| Media storage | `saveOrganizationMedia` rejects non-images and files over 8 MB. `assertMediaBelongsToOrganization` checks the id prefix. `resolveMediaAbsolutePath` uses `startsWith` without a separator (R16). Signed publish URLs are bearer capabilities (R10). | Image studio can store PNG outputs only after quota and path rules in the security note. Video MIME and larger files are a different package. |
| Gallery | `workspace-gallery.ts`, `schema/workspace-gallery-image.ts`, `api/gallery/route.ts`. | New rows for generated stills. Video needs another table or an explicit column decision. |
| Upload routes | `api/media/upload/route.ts`, gallery upload, idea picker `accept="image/jpeg,image/png,image/gif,image/webp"`. | Product-photo picker uses this allow-list. Do not widen it in the image packages. |
| Publish worker | Job id is the post id. Provider is called before the published mark (R4, R5, R6). | Creative jobs must not be enqueued on `publish`. Social video is VID-06 and inherits these risks until a maintenance package fixes them. |
| Entitlements | Connected-account cap from organization metadata or `MAX_CONNECTED_ACCOUNTS`. No subscription (D7, R11). | Generation quotas are new. Do not overload `maxConnectedAccounts`. |
| Facebook, Instagram, LinkedIn | Photo or text. Graph version constant `v21.0`. | No video until VID-06 re-validates the current Graph and LinkedIn APIs. |
| Nav | Routes from `getDashboardNavRoutes` in `apps/web/src/lib/i18n/dashboard-nav`. | A Creative Studio item is a later UI package, with English and Bangla strings. |

## Do not reuse as the generation record

Post rows, inbox events, and content ideas are the wrong lifecycle. Generation needs its own job and attempt records (architecture note).
