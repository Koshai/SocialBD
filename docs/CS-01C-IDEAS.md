# CS-01C Ideas characterization

**State:** accepted as Ideas characterization within the coverage below. This is not full Ideas product acceptance, visual acceptance, or production security acceptance. The Remove image control is not a passing UI test.

The checkpoint continues `feat/cs-01-test-foundation` after CS-01B-R1 `0dcbe66`. Local `main` was not moved.

## Infrastructure acceptance

Owner authorization of CS-01C accepts CS-01A `fbe854b`, CS-01B `b3e0d16`, and CS-01B-R1 `0dcbe66` as testing infrastructure only. Independent review reproduced two complete acceptance cycles on CS-01B-R1. Limitations that remain part of that acceptance:

- Socket isolation is process-level, not an OS firewall.
- Browser, native addons, and a future FFmpeg process started without the preload can still open sockets.
- R16, R19, and R20 are not fixed.
- Login screenshots are not Figma goldens.

## Harness corrections in this package

- `parseConnectArgs` rejects a TCP port with no host, and an object with neither a host nor a port, before `Socket.connect` runs. A local IPC path is left to Node because Turbopack workers use one. It is not a network allow-list. Unauthorized hosts are rejected by the same check. Playwright still aborts non-allowlisted browser URLs.
- `pnpm test:typecheck` and `pnpm test:build` spawn Turbo with `acceptanceEnv()` and `NODE_OPTIONS` pointing at the preload. A parent sentinel does not appear in that environment.
- The member test again asserts that the org B option is absent from the workspace list, and still checks the idea JSON 200 and the approve JSON 403.

## Component

`IdeasWorkspace` (`apps/web/src/components/ideas/ideas-workspace.tsx`) is the client for `/dashboard/ideas`. The server page loads brainstorm ideas, counts, campaigns, and tags for the active organization. Mutations go to `POST/GET /api/ideas` and `GET/PATCH/DELETE /api/ideas/[ideaId]`. AI goes to `POST /api/ai/idea`, which calls `generateContentIdea`, `expandContentIdea`, or `brainstormContentIdeas` in `apps/web/src/lib/openai-ideas.ts`. Those call `chatCompletion`, which fetches `https://api.openai.com/v1/chat/completions`. Persistence is `packages/db/src/content-ideas.ts`. Tags are names, created in the active organization. Campaigns are ids. Gallery is either a starter id from `idea-gallery.ts` or a workspace gallery row. `canEditContentIdea` allows owner and admin, and a member who created the row. The composer link is `/dashboard/composer?ideaId=`. The composer reads that idea for the active organization and does not publish by opening the page.

Consumers: the dashboard Ideas route, the composer `ideaId` query, and the gallery picker. Creative Studio does not have a route.

Empty title is stored as `Untitled idea`. Empty body is stored. There is no required-field rejection on the idea API. The editor Cancel closes the form without a request. Delete asks for `window.confirm`.

## Tests

| Check | Evidence |
| --- | --- |
| Create, reload, edit, keep body, delete | `tests/e2e/ideas.spec.ts` and `content_idea` |
| Empty title and cancel | same file |
| List and archived empty state | same file |
| Generate, expand, brainstorm, malformed, empty, provider error | browser calls `/api/ai/idea`; the preload answers `api.openai.com` only for the synthetic key and a `CS01-MODE:` brief |
| Tone | the editor select is set to professional before generate |
| Starter image, tags, new campaign | UI plus SQL |
| Workspace image | `POST /api/ideas` with `cs01-gallery-a` |
| Remove association | `PATCH` with null gallery ids |
| Handoff | composer URL, banner, idea row unchanged, published count unchanged |
| Cross-tenant read, update, delete, gallery, forged organization id | JSON status and `content_idea.organization_id` |
| Member workspace list | `tests/e2e/member-authz.spec.ts` |
| Parsing and missing key | `tests/unit/openai-ideas.test.ts` |
| No client timeout | that unit test reads `openai-client.ts` and expects no `AbortSignal` |

The acceptance server sets `OPENAI_API_KEY` to `cs01-synthetic-openai-key`. The preload returns the fixture and does not open a socket to OpenAI. Unit tests mock `fetch` in-process. Those are not the same layer.

## Gaps

- The idea AI form has tone, not a language selector. Caption language stays on the caption route and was not part of this browser flow.
- `chatCompletion` has no timeout. A delayed provider was not hung in CI.
- The Remove image button did not clear a saved starter id in a direct click, so removal is asserted through `PATCH`.
- The button path for saving every brainstorm suggestion was not executed. The suggestions render.
- Upload of a new workspace file was not executed. The existing fixture image was linked.
- Dark English and light Bangla were not captured. Desktop English light and mobile Bangla dark were captured under `test-results`.
- Composer editing, scheduling, and approval remain CS-01D.
- No Figma file exists. Screenshots are characterization only.

## Two cycles

2026-12-08, after the socket and build split. Security exit 1 is required (R16 and R21).

| Cycle | test | integration | e2e | security | typecheck | build |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 19 passed, exit 0, 5.0s | 8 passed, exit 0, 4.0s | 23 passed, exit 0, 38.1s | 2 failed, 1 passed, exit 1, 2.9s | exit 0, 9.1s, 0 cached | exit 0, 23.1s, `injected env (0)` |
| 2 | 19 passed, exit 0, 5.1s | 8 passed, exit 0, 3.9s | 23 passed, exit 0, 38.6s | 2 failed, 1 passed, exit 1, 2.8s | exit 0, 8.8s, 0 cached | exit 0, 22.6s, `injected env (0)` |

The previous baseline was 12 unit/component/visual tests, 8 integration tests, and 14 browser tests. This package adds the Ideas cases on top of those.

## Defect

R21: a campaign id from another organization is stored. The security test must stay red. Production authorization was not changed.
