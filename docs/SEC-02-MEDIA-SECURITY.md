# SEC-02 media containment and image validation

Submitted local remediation. Not owner-accepted. Not pushed.

Starting commit: `de1b0b503a7b722b685becef0fcfb8ccae9b562b` (`origin/main` after pull request #7). Branch: `fix/sec-02-media-security`. Local `main` was not reset.

## Original defect

R16: `resolveMediaAbsolutePath` used `absolute.startsWith(root)`, so a sibling directory whose path shares that prefix was accepted. The pre-change security test failed on that case and passed parent traversal. Pre-remediation lifecycle on this branch: 23 unit, 9 integration, 35 E2E, 45 visual, defects 4 failed and 4 passed, security 2 failed and 2 passed (R16 and R21).

## Boundary

Uploads enter `POST /api/media/upload` and `POST /api/gallery`. Starter SVGs enter only through `getGalleryImageById` and `importGalleryImageForOrganization`, then Sharp converts that known file to PNG and `saveOrganizationMedia` validates the PNG. Posts and post edits call `requireOwnedStoredImage` before any insert or publish enqueue. Previews use `GET /api/media/...` after organization membership. Instagram fetch uses `GET /api/media/publish/[token]`; the signature does not bypass path containment. The worker and publisher read through `readOrganizationMedia`.

## Contract

Stored references are `organizationId/fileId.extension` with one slash. Organization ids are text matching `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$` (fixtures such as `cs01-org-a`, not assumed UUIDs). New file ids are `crypto.randomUUID()`. Extensions are `jpg`, `jpeg`, `png`, `gif`, or `webp`. The parser rejects nulls, backslashes, colons, percents, absolute and drive paths, extra segments, and `..`. It does not decode repeatedly.

Lexical containment uses `path.relative` segment checks, so a sibling prefix cannot match. The configured storage root may be a deployment link; `realpath` of that root is the trusted root. Child symlinks and Windows junctions must stay inside it, and `lstat` rejects a linked file or organization directory. New files use exclusive create (`wx`). A check-then-open race against a local attacker who can replace directories is not fully closed by portable Node APIs. The host must not grant untrusted users write access to the storage root.

## Images

Sharp 0.35.6 is declared on `@socialbd/db`. JPEG, PNG, GIF, and WebP only. Declared MIME must match the decoded format. Limits: 8 MiB, 8192×8192, 40 million pixels per frame, 100 frames, 80 million cumulative pixels. Each frame is decoded with `failOn: "error"` via `stats()`. Original bytes are stored unchanged, including metadata. SVG is not an upload format. Starter SVGs stay on the trusted catalog path under `public/gallery` and are converted before storage.

## Upload and cleanup

Both multipart routes read the body with a cap of 8 MiB plus 64 KiB before `formData()`, and reject more than one file part. A lying `Content-Length` above the cap is rejected. A missing length is still capped by the stream read. This is application enforcement, not a reverse-proxy limit. Gallery insert failure deletes only the file just created. Uncertain commit outcomes are not cleaned up. Historical files are not bulk-deleted.

## Retrieval

Private and signed responses set `X-Content-Type-Options: nosniff` and a MIME from the extension. Unknown extensions are not served as JPEG. Signed tokens still use the existing HMAC. Invalid paths inside a token fail in `parseCanonicalMediaPath` and `readOrganizationMedia`. Complete token issuance and revocation remain SEC-06.

## Regression

`tests/security/media-prefix.test.ts` still contains the original R16 case and now passes. `tests/unit/media-security.test.ts` adds 9 tests: canonical rejection, PNG/JPEG/WebP/GIF, MIME mismatch, exclusive write, and a Windows junction escape (executed on this machine; the link was rejected). `pnpm test` is 32 passed. Two acceptance cycles each passed 32 unit, 9 integration, 35 E2E, and 45 visual. Defects stayed 4 failed and 4 passed. Security stayed 3 passed and 1 failed (R21). Typecheck and build were uncached. Small-image validation in the unit file finished in about 109 ms locally. High-resolution and concurrent production capacity were not measured and are not guaranteed.

Declaring Sharp 0.35.6 on `@socialbd/db` did not change the unique advisory count. A 2026-12-09 re-audit still reports 14 unique advisories and 17 module records (metadata low 5, moderate 7, high 2, critical 3).

R21, the three R22 caption-only operations, and R23 stay failing. No schema change. Linux packaging of the storage root was not re-verified. Video, AI generation, and media provenance are out of scope.

## SEC-02-R1

Parent checkpoint: `680d594834cb855dbef0e7b504ecfc35a4d6b867`. Agent B read workspace B through a junction placed at workspace A inside the trusted root. Reads now require the organization directory itself not to be a link, and the file's real path to be that directory's own file. Writes use the same organization-directory rule. Hard links with `nlink > 1` are rejected. On this Windows host the cross-workspace junction test ran and was rejected. A file symlink returned EPERM and is skipped, not passed. A hard link was created and rejected. A linked storage root still allows reads of real organization directories beneath it.

Gallery insert uses `settleGalleryInsert`. The new file is deleted only when the follow-up lookup shows no row. A row found after an insert error, a lookup error, or a failed delete keeps the file. A committed row pointing at a deleted file is not produced by that path.

Validation stays on Sharp `failOn: "error"`. `stats()` decodes each frame. `failOn: "warning"` was not adopted, because it would accept images the error policy rejects. A 8193-pixel-wide JPEG is rejected. Animations are not flattened.

Admission is process-local: 2 active validations, 4 waiters, 2 second wait, then "Image processing is busy." Upload and gallery take that slot before reading the body. Nested validation on the same chain does not take a second slot. Several processes need their own planning. This is not a throughput certificate. The small-image unit file remains about 100 ms. 1080 and 2160 timings were not separately certified beyond the dimension rejection fixture.

Multipart fields are `file` for upload and `file`, `category`, `name` for gallery. More than six fields, or a file under another name, is rejected.

File symlink creation is the privilege-blocked case. Linux was not executed. SEC-06, R21, R22, and R23 remain open. This correction is not owner-accepted.

Two lifecycles after the private-preview session check, both on 2026-12-09: setup 0, unit 37 passed and 1 skipped (file symlink EPERM), integration 9, typecheck 0 (uncached), build 0 (`@socialbd/db` and `@socialbd/worker` only), e2e 36 passed, visual 45 passed, defects 4 failed and 4 passed (three R22, one R23), security 3 passed and 1 failed (R16 green, R21 red), teardown 0. Anonymous private retrieval is checked with a cookie-less `fetch`. A Playwright `browser.newContext()` on this host still received the image bytes, so that client is not the anonymous evidence. 1080, 2160, and concurrent admission timings were not measured. Turbopack still warns that `path.resolve(getMediaStorageRoot())` traces the project.

## Rollback

Restore this branch's media files and `packages/db/package.json` / lockfile sharp entry from `de1b0b503a7b722b685becef0fcfb8ccae9b562b`, then `pnpm install --frozen-lockfile`. No database rollback. Existing `organizationId/file.ext` objects remain readable if they match the contract.
