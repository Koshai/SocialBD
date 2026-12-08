# Risk register

M0A findings. "Confirmed" means the code or command output shows it. "Hypothesis" means a plausible failure that still needs a test. No secret values are recorded here.

| ID | Topic | Class | Finding |
| --- | --- | --- | --- |
| R1 | Tenant isolation | Hypothesis | Dashboard APIs sampled use `requireActiveOrganization` and pass `organizationId` into queries (`api/posts/route.ts`, `api/agents/route.ts`). No automated cross-tenant test exists, so isolation is not confirmed. |
| R2 | Session and auth | Confirmed gap | Better Auth is wired (`apps/web/src/lib/auth.ts`). Unauthenticated `/dashboard` redirected to `/login` in M0A. Authorization rules for publish vs member are not covered by tests. |
| R3 | OAuth token storage | Confirmed | `connected_account.access_token` is a plain `text` column. Application code does not encrypt it. |
| R4 | Publish concurrency | Confirmed code path | Queue job id is the post id (`apps/worker/src/index.ts`). The worker still calls the provider before `markPostPublished` (`publish-job.ts`). A crash in between can double-post. Not reproduced at runtime. |
| R5 | Ambiguous provider outcome | Hypothesis | If the provider times out after accepting the post, the code marks failure or retries from `draft`/`scheduled` only. There is no stored provider request id before the call. |
| R6 | Database and queue consistency | Confirmed pattern | The row is committed by the web process and the job is added separately. There is no outbox table. A crash between commit and enqueue relies on the worker's 60s due-post poll for scheduled posts. |
| R7 | Webhooks | Confirmed code, unverified runtime | Signature uses HMAC-SHA256 and `timingSafeEqual` (`api/meta/webhook/route.ts`). Dedup is the unique index on `inbox_event.external_id`. No live signed request was sent. |
| R8 | Migration recovery | Confirmed | `migrate-all.mjs` replays nine SQL files with no history table. A second run on an empty database succeeded because statements are conditional. Checksums and partial-failure recovery are not recorded. `drizzle-kit migrate` is a second, unused path (no `drizzle/meta` journal). |
| R9 | AI agent safeguards | Hypothesis | Agents are organization-scoped in the routes that were read. Prompt-injection and "do not invent policy" controls were not reviewed end to end and were not executed. |
| R10 | Media access | Confirmed split | Authenticated reads check the organization prefix (`assertMediaBelongsToOrganization`). Signed public URLs (`media-publish-token.ts`) authorize by HMAC and expiry, then read any relative path that passes `resolveMediaAbsolutePath`. That is intentional for Instagram and is also a bearer capability. |
| R11 | Entitlements | Confirmed partial | Only the connected-account limit is enforced in `plan-limits.ts`. It can be raised from organization metadata or `MAX_CONNECTED_ACCOUNTS`. There is no subscription record. |
| R12 | Dependencies | Confirmed audit | `pnpm audit` on 2026-12-01: 68 advisories, 8 critical, 36 high, 21 moderate, 3 low, across 590 dependencies. Critical names included `next`, `better-auth`, `shell-quote`, and `cross-spawn`. Not upgraded in M0A. Several Next.js issues apply only when the vulnerable feature is enabled; image config was not set in `next.config.ts`. |
| R13 | Secrets in local files | Confirmed local, not in Git | `.env` and `.env.example` match `.gitignore` (`.env` and `.env.*`). `git ls-files` does not track them. The example file on disk contains credential-shaped values. Rotate them if they were ever real. They are not copied into this register. |
| R14 | Deploy and recovery | Hypothesis | `DEPLOY-LINODE.md` describes a single VPS, Docker Postgres, and Valkey. M0A did not inspect the server, backups, or restore drill. A single volume without a tested backup is a recovery gap if that document matches production. |
| R15 | Toolchain | Confirmed | `pnpm lint` failed. `packages/db` scripts are linted as browser-style source (`process` undefined): 75 errors. `apps/web` lint: 17 errors and 3 warnings, including React compiler hook rules. `pnpm typecheck` and `pnpm build` succeeded. |
| R16 | Path prefix check | Confirmed by test | `resolveMediaAbsolutePath` uses `absolute.startsWith(root)` without a trailing separator. `pnpm test:security` fails on a sibling directory whose path shares that prefix (`tests/security/media-prefix.test.ts`). Not exploited. The test must stay red until a maintenance package fixes the helper. |
| R18 | Audit count drift | Confirmed | `pnpm audit --audit-level=low` on 2026-12-07: 71 advisories (8 critical, 38 high, 22 moderate, 3 low). M0A on 2026-12-01 was 68 (8 critical, 36 high, 21 moderate, 3 low). Critical names are still `next`, `better-auth`, `shell-quote`, and `cross-spawn`. Not upgraded in CS-01. |
| R19 | Login contrast | Confirmed by axe | Login page, desktop and mobile, axe-core 4.10: serious `color-contrast` on the English toggle, the word "Ora", the submit button, and "Create an account". Teal `#0d9488` ratio 3.74, coral `#f97316` ratio 2.8. Existing UI. Not restyled. |
| R20 | Sign-out server error | Confirmed log, session still ended | During CS-01B sign-out, Better Auth logged `TypeError: Cannot read properties of null (reading 'token')`. The browser still landed on `/login` and `/dashboard` stayed on `/login`. Not fixed in CS-01B. |

## Audit command

`pnpm audit --audit-level=low` exited 1 in about 2.1 seconds. Counts are from `pnpm audit --json` metadata. Advisory titles were summarized; lockfile upgrades were not applied.
