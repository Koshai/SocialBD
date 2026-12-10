# SEC-02 media containment and image validation

Accepted as media containment and actual image validation, with the bounded limitations below. This is not production security certification, deployment acceptance, product acceptance, Figma acceptance, or SEC-06 acceptance. Verified checkpoint: `8ba2f70f24e0e75007d65316a0823f9f539c8075`.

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

`pnpm test:build` runs Turbo with `--filter=@socialbd/db --filter=@socialbd/worker` because a Turbo `build` of `@socialbd/web` would launch `next build` without the acceptance preload. The harness then deletes `apps/web/.next` and runs Next.js 16.4.5 directly under that preload, with repository `.env` reads replaced by empty files. The web server is `next start` of that output with `reuseExistingServer: false`.

At `680d594` and at this correction, validation is `sharp(buffer, { failOn: "error", limitInputPixels, animated: true }).metadata()` followed by `stats()` once for a single frame and once per page when `metadata.pages > 1`. `failOn: "warning"` was only compared through `metadata()` on one valid JPEG, which returned the same format. That comparison does not show whether warning mode would accept a damaged image. The implementation keeps `failOn: "error"`. Original bytes are stored. A 101-frame 1x1 GIF is rejected for frame count. An 8193-pixel-wide JPEG is rejected for dimensions. A cumulative-pixel fixture was not generated: crossing 80 million decoded pixels would allocate a large buffer. The guard still runs on metadata before `stats()`.

Admission is process-local through `AsyncLocalStorage`: 2 active operations, 4 waiters, 2 second wait, then "Image processing is busy." A nested call on the same chain does not take a second slot. Concurrent callers do. One measurement on this Windows host, not a capacity certificate: 1080 JPEG 7205 bytes in 29 ms (RSS delta about 4.7 MB); 2160 JPEG 27606 bytes in 59 ms (about 12.3 MB); 3840x2160 JPEG 48868 bytes in 105 ms (about 12.1 MB); 64x64 two-frame GIF 206 bytes in 30 ms; two concurrent 1080 validations 39 ms; four concurrent 87 ms. The seventh concurrent admission was rejected. Process RSS was about 160 MB during that test.

Gallery deletion requires a PostgreSQL class 22 or 23 error, which aborts the statement, and a follow-up lookup that finds no row. A connection-class error, any error without that code, a lookup failure, or a row found after the error keeps the file.

Anonymous browser checks use `browser.newContext({ storageState: { cookies: [], origins: [] } })` for both direct HTTP retrieval and page navigation. The cookie jar is empty, the navigation request sends no cookie, and both responses are 404. The private response is `Cache-Control: private, no-store`. The earlier image bytes came from `browser.newContext()` with no storage state while the desktop project was signed in as the owner. That bare context was not re-measured after the assertion changed, so this pass does not separate inherited project storage from a shared browser cache. A cookie-less `fetch` is not the regression. File symlink creation remains EPERM on this host and is skipped, not passed. Linux was not run. SEC-06, R21, R22, and R23 remain open. This correction is not owner-accepted.

Two lifecycles after the fresh-web-build change, both on 2026-12-09, each deleting `.next` first: setup 0, unit 40 passed and 1 skipped, integration 9, typecheck 0 uncached, build 0 with `injected env (0)` and distinct `WEB_BUILD_ID` values `M37Nij_cwtpJANvNnpWUE` and `FQ4sftWFqmdrqpo44KgFL`, e2e 36, visual 45, defects 4 failed and 4 passed, security 3 passed and 1 failed, teardown 0. The anonymous browser assertions passed on those builds. A cumulative-pixel image above 80 million pixels was not executed. Frozen install was the existing lockfile; this pass did not run a separate install.

## Owner acceptance

Accepted at `8ba2f70f24e0e75007d65316a0823f9f539c8075`. Parent of the documentation commit is that checkpoint. History kept: `680d594`, `3f93f71`, `7747bfe`, `8ba2f70`. R16 is remediated. R21, the three R22 caption-only failures, and R23 stay unresolved. The dependency audit remains 14 unique advisories and 17 advisory-module records. Those vulnerabilities are not described as patched.

Independent verification recorded: frozen-lockfile installation successful; 40 unit, component, and visual-utility tests passed; one Windows file-symlink test skipped; 9 integration tests passed; 36 functional E2E tests passed; 45 dedicated visual tests passed; 130 ordinary passing executions; security 3 passed and 1 failed; known defects 4 passed and 4 failed; uncached typecheck successful; fresh Next.js 16.4.5 production compilation successful; independent `WEB_BUILD_ID` `GG1lUaZa7Ifwk2sMsFQYX`; injected environment count 0; disposable resource cleanup successful.

Bounded limitations, not converted into passes:

- Agent C executed Linux filesystem and animation probes at `3f93f71`. The filesystem implementation is unchanged at `8ba2f70`, so that Linux evidence remains applicable.
- The Windows file-symlink test remains an explicit skip.
- Untrusted processes must not have write access to the media storage root.
- Portable filesystem operations do not eliminate a malicious concurrent directory replacement.
- Open-handle `fstat` does not repeat the link-count check.
- Explicit empty-context anonymous retrieval returned 404 on the fresh production build. The earlier bare `browser.newContext()` anomaly was not conclusively explained.
- Per-frame decoding was demonstrated, including rejection of a damaged later GIF frame. The cumulative pixel check runs before full-frame decoding. Its dedicated boundary fixture is still missing. The decoder keeps `failOn: "error"`.
- Gallery uncertain-outcome handling was verified by code inspection and unit tests, not by live database fault injection.
- Process-local admission allows two active operations, four waiters, and a two-second wait. A future caller must not use parallel nested work to bypass admission through an inherited `AsyncLocalStorage` context. Aggregate production capacity is unverified.
- Complete signed-media authorization remains SEC-06.
- No approved Figma visual references were established.

SEC-01A and SEC-01B remain proposed and unstarted. SEC-03 is the next proposed package, tenant relationship integrity and R21, and is not started. FIX-01, FIX-02, CS-02, SEC-06, AI Image Studio, and AI Video Studio are outside this acceptance. No further implementation is authorized.

## Rollback

Restore this branch's media files and `packages/db/package.json` / lockfile sharp entry from `de1b0b503a7b722b685becef0fcfb8ccae9b562b`, then `pnpm install --frozen-lockfile`. No database rollback. Existing `organizationId/file.ext` objects remain readable if they match the contract.
