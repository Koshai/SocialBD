# FIX-02 Ideas image removal

Accepted as the bounded Ideas image-removal correction at `066462a8bbd5bacada317d5a97a306bbee2171f8`, including FIX-02-R1. This is not complete Ideas product acceptance, visual design acceptance, production security certification, or deployment acceptance. Independent review of `5fea3e21d602374702d5cc8fc41e407fc6d228c6` passed the normal removal workflows and withheld acceptance because Remove image still required a resolved preview.

Branch: `fix/fix-02-ideas-image-removal` from `3a57723e7277952e8fb4c0c1ed2bf1334788b82c` (`origin/main` after pull request #10). Local `main` was not moved.

## Root cause

The pre-change baseline on that commit was unit 41 passed and 1 Windows file-symlink skip, integration 9, functional e2e 37, visual 45, security 5, defects 7 passed and 1 failed (R23). Build id `0HbwJCPSElZTvbRFC1UDO`. Injected env 0.

`IdeaGalleryPicker` kept `selectedWorkspaceMeta` only after a click on a tile in the current grid. The preview used `selectedWorkspaceFromList ?? selectedWorkspaceMeta`. After reopen, meta starts null. A saved workspace image that is not in the current category or search therefore has no preview. The Remove image control renders only when both a preview and a label exist, so that saved image could not be removed from the control. The same fallback could show the previous image when a later idea's workspace id was absent from the grid.

Starter images still resolved through `getGalleryImageById`, independent of the grid. The Ideas API already stored explicit JSON null as SQL null in both association columns, and omitted gallery keys on an unrelated PATCH still leave the stored associations. Remove image was not a gallery delete.

## Correction

`resolveSelectedWorkspacePreview` returns a preview only when its id is the current workspace id. A null selection drops the cache. When the current id is missing from the filtered grid, the picker loads `/api/gallery?category=all` and keeps that preview so Remove image stays available. Choosing a starter or workspace image still replaces the other. Remove image clears both draft fields. Save sends both keys. Cancel closes without PATCH. A failed save leaves the editor open, shows the error, and does not write nulls. The workspace gallery row and its stored bytes are not deleted.

Layout, controls, styling, and translations are unchanged. Visual references were not regenerated. SEC-02 media checks and SEC-03 tenant checks are unchanged.

## Evidence

Authenticated browser tests in `tests/e2e/ideas-image-removal.spec.ts` and the mobile Bangla dark case in `tests/e2e/ideas-mobile.spec.ts` click the existing Remove image control. They check the save response, both SQL columns, reload, and the reopened editor. The workspace case changes category and search so the tile is absent, then still removes it, and checks the gallery row and a successful authenticated read of the stored bytes. Cancel leaves `eid-gold`. A forced HTTP 500 shows "Could not save idea." and leaves the starter id. Starter and workspace replace each other. Opening those ideas in sequence shows only the current label. Promote after removal does not show the composer upload preview, and the caption-only draft stores null media. Title, body, status, and tags stay on the cleared starter idea.

`tests/unit/idea-gallery-selection.test.ts` checks that a cached preview for a different id is ignored.

## Verification

Two independently initialized cycles after the helper import fix. Each used `pnpm install --frozen-lockfile`, then setup, unit, integration, uncached typecheck, fresh production build, e2e, visual, defects, security, and teardown. Injected env 0. Visual references were not regenerated.

| Check | Cycle 1 | Cycle 2 |
| --- | --- | --- |
| Unit | 42 passed, 1 skipped | 42 passed, 1 skipped |
| Integration | 9 | 9 |
| Typecheck | 0 | 0 |
| Web build | `zLpytOiIHp6ld6-G1o53g` | `agc0ktvs5uiM0uBI60Unm` |
| Functional e2e | 43 passed | 43 passed |
| Visual | 45 passed | 45 passed |
| Defects | 7 passed, 1 failed (R23) | 7 passed, 1 failed (R23) |
| Security | 5 passed | 5 passed |
| Teardown | 0 | 0 |

Ordinary passing executions: 42 + 9 + 43 + 45 = 139. The new image-removal tests are inside that e2e count, including the mobile Bangla dark removal. Desktop English light is the default for the desktop project. R16 and R21 stayed in the 5 passing security tests. R22 stayed in the passing defect tests. The Windows file-symlink case stayed an explicit skip. An earlier pair is not evidence: the unit file imported a module whose `@/` alias the unit runner does not resolve, and the second e2e of that pair failed the existing member authorization request with HTML while source was still changing.

## Separate Instagram gap

Pull request #10 left full-edit validation short of create. `POST /api/posts` rejects an Instagram account when `mediaPath` is absent. Full-edit `PATCH /api/posts/[id]` parses media and does not apply that Instagram check. FIX-02 does not change it. It has to be remediated before production Instagram publishing.

## Limitations

No schema change. No gallery storage redesign. R23 remains. SEC-01A, SEC-01B, SEC-04, SEC-05, and SEC-06 are not started. Creative Studio is not started. No live provider calls. This package is not production, deployment, design, or product acceptance.

## FIX-02-R1

The reviewed commit kept Remove image behind both a preview and a label. An association whose metadata or bytes cannot be resolved therefore still had no removal control.

The control now renders for any starter or workspace association. A resolved preview keeps the existing image and name. An unresolved association uses the existing `ideas.galleryLoadFailed` string inside `ideas.gallerySelected` and still shows Remove image. Empty selection shows no control. The category=all lookup still ignores a response after the selection changes, including a response that arrives after the effect is cancelled. It does not call the selection setter, so a late response cannot restore a cleared association or paint another idea's metadata.

Browser coverage now includes a metadata HTTP 500, where Remove image stays available, save writes both columns as SQL null, reload stays clear, and the gallery row and media bytes remain. A held `category=all` response is released only after Remove image, and the released preview does not return. The starter removal test also keeps the campaign name with the title, body, status, and tags.

The historical CS-01C note that a starter click did not clear a saved id is not attributed to the workspace-preview cache.

`GET /api/gallery?category=all` returns the organization's gallery without a page size. Tenant-scoped retrieval of one asset by id, and a bounded gallery list, are prerequisites for large-scale Creative Studio gallery integration. Neither is implemented here.

Two cycles after this correction: unit 42 passed and 1 skipped, integration 9, typecheck 0, e2e 45, visual 45, defects 7 passed and 1 failed (R23), security 5, teardown 0. Builds `wmx1YT5fUynaVZJbEKLbY` and `uUNy_QZG---8FH2X_NWeX`. Injected env 0. Ordinary passing executions: 42 + 9 + 45 + 45 = 141. The previous 139 remain, plus the two new browser tests. R16, R21, and all three R22 assertions stayed green. R24 is unresolved. Visual references were not regenerated.

## Rollback

Restore `idea-gallery-picker.tsx` and remove `idea-gallery-preview.ts`, `tests/unit/idea-gallery-selection.test.ts`, `tests/e2e/ideas-image-removal.spec.ts`, and the mobile removal test from `3a57723`. No migration to reverse.

## Owner acceptance

Accepted on top of `066462a8bbd5bacada317d5a97a306bbee2171f8`. The original implementation is `5fea3e21d602374702d5cc8fc41e407fc6d228c6`. Removing an image detaches the idea association. It does not delete the workspace gallery row or the stored media file.

Independently verified behavior: starter and workspace removal; removal while the image is outside the current category and search; starter and workspace replacement; cancel keeps the stored association; a failed save keeps the stored association; opening different ideas does not keep the previous preview; a metadata lookup that returns HTTP 500 still allows removal and save; a delayed `category=all` response does not restore a cleared selection; campaign, title, body, status, and tags remain; both association columns persist as SQL null; the original gallery row and media stay readable; composer handoff after removal does not attach the removed image; mobile Bangla dark starter removal works.

Independent checkpoint `066462a`: frozen-lockfile installation passed; unit 42 passed and 1 Windows file-symlink skip; integration 9; functional e2e 45; dedicated visual 45; 141 ordinary passing executions; security 5 passed, exit 0; defects 7 passed and 1 failed; R16, R21, and all three R22 assertions pass; R23 remains failing; uncached typecheck passed; fresh Next.js 16.4.5 production build passed; independent `WEB_BUILD_ID` `bbTkpmdJBbHyXUuhgyLxX`; injected environment count 0; disposable cleanup passed. The corrective implementation cycles `wmx1YT5fUynaVZJbEKLbY` and `uUNy_QZG---8FH2X_NWeX` are also evidence. Earlier mixed-source and failed-import cycles are not acceptance evidence. Visual references were not regenerated.

A failed media-byte response was not separately exercised in the browser. Removal availability is independent of byte availability by source inspection. The historical CS-01C starter-click failure is not attributed to the workspace-preview cache. R23, R24, and R25 remain open. `GET /api/gallery?category=all` retrieves the entire organization gallery. Tenant-scoped asset-by-id retrieval and bounded gallery listing are prerequisites for large-scale Creative Studio gallery integration and are not implemented. R25 does not block the provider-independent CS-02 foundation. Dependency advisories and release gates remain open. SEC-02 and SEC-03 limitations are unchanged. The Windows file-symlink skip remains. No Figma design reference is approved. No production data access or live-provider verification occurred. CS-02 is the next proposed package and is not started.
