# CS-01 acceptance report

**State:** CS-01A (`fbe854b`), CS-01B (`b3e0d16`), and CS-01B-R1 (`0dcbe66`) are accepted as testing infrastructure only. CS-01C (`33a7f83`) is accepted as Ideas characterization within `docs/CS-01C-IDEAS.md`. CS-01D (`15227fd`) is accepted as Create Post characterization within `docs/CS-01D-COMPOSER.md`. CS-01E (`a490bb0`) is accepted as visual characterization infrastructure within `docs/CS-01E-VISUAL.md`. CS-01F (`4b95b68`) is accepted as the testing foundation within `docs/CS-01F-FINAL-FOUNDATION.md`. That is not production, security, accessibility, visual design, or Figma acceptance. The verified counts are 23 unit/component/visual, 9 integration, 35 functional E2E, and 45 visual tests (112). Security stays 2 passed and 2 failed. Known defects stay 4 passed and 4 failed.  
**Branch:** `feat/cs-01-test-foundation`  
**Base:** `669297e1bc8920059e7e11e326bfa6777c8ad7dd` (CS-00). Remote main at session start: `b0fcb45529b0ed2cb7643faa4a08f59f074df13b`. Local `main` left at `b860ec0`.  
**Date:** 2026-12-07  
**No push.** No CS-02.

## Starting state

Clean `discovery/cs-00-creative-studio` at `669297e`, matching its upstream. `git diff 669297e -- . ":(exclude)docs"` was empty, so CS-00 was documentation-only. New branch `feat/cs-01-test-foundation` was created from that commit. No worktree besides this checkout.

## Baseline before test dependencies

| Command | Result |
| --- | --- |
| Node | v22.17.1 |
| pnpm | 11.1.2 |
| `pnpm install --frozen-lockfile` | Exit 0 |
| `pnpm lint` | Exit 1. Turbo stopped on `@socialbd/worker`: 3 warnings, max 0. |
| `pnpm --filter @socialbd/db lint` | Exit 1. 75 errors, 29 warnings. Same class as M0A (`process` / `console` in scripts). |
| `pnpm --filter @socialbd/ui lint` | Exit 0 |
| `pnpm typecheck` | Exit 0. 5 tasks. |
| `pnpm build` | Exit 0. Next compiled. |
| `pnpm audit --audit-level=low` | Exit 1. 71 advisories: 8 critical, 38 high, 22 moderate, 3 low. |

M0A on 2026-12-01 was 68 advisories (8 critical, 36 high, 21 moderate, 3 low) and web lint 17 errors / 3 warnings. Web lint still fails on the React compiler rules (analytics JSX in try/catch, privacy/terms components created during render, setState in effects). The exact web count was not re-summed after truncation. No lint was fixed. Critical advisory names remain `next`, `better-auth`, `shell-quote`, and `cross-spawn`, including unauthenticated Next.js RCE advisories. They were not upgraded. No production host was contacted.

## Dependencies added

Root devDependencies only: `vitest@3.2.4`, `jsdom@26.1.0`, `@testing-library/react@16.3.0`, `@testing-library/dom@10.4.0`, `@testing-library/jest-dom@6.6.3`, `@playwright/test@1.57.0`, `axe-core@4.10.3`, `@axe-core/playwright@4.10.2`, `pixelmatch@7.1.0`, `pngjs@7.0.0`, and `react` / `react-dom` at the existing `19.2.4` so component tests can resolve React. `apps/web` still declares `next@16.2.6`. Storybook was not installed. Playwright Chromium is build v1200 (Chromium 143.0.7499.4).

## Commands

| Script | What it runs |
| --- | --- |
| `pnpm test` | Vitest: `tests/unit`, `tests/component`, `tests/visual` |
| `pnpm test:unit` | Unit only |
| `pnpm test:component` | Component only |
| `pnpm test:integration` | Environment guards plus disposable Postgres and Valkey |
| `pnpm test:e2e` | Playwright, port 3011, desktop and Pixel 5, timezone `Asia/Dhaka`, device scale 1 |
| `pnpm test:cs01:setup` | Create labeled disposable containers, migrate, and seed |
| `pnpm test:cs01:reset` | Drop and recreate `queueora_cs01`, flush Valkey, wipe media, migrate, seed |
| `pnpm test:cs01:teardown` | Remove the containers only after label, image, and loopback-port checks |
| `pnpm test:typecheck` | `turbo typecheck --force` |
| `pnpm test:build` | `turbo build --force` |
| `pnpm test:visual` | pixelmatch fixtures |
| `pnpm test:security` | Media path tests. Expected to fail. |
| `pnpm test:regression` | Fast tests, then e2e, then security. Security failure fails the command. |

A temporary test `expect(true).toBe(false)` in `tests/unit/probe.test.ts` failed Vitest (exit 1, "expected true to be false") and was deleted.

## Results

| Slice | Result |
| --- | --- |
| Unit | 5 passed. Caption language, tones, image MIME and 8 MB cap, cross-organization media prefix, outbound host block. |
| Component | 1 passed. `Button` accessible name "Save draft". |
| Visual utility | 3 passed. Identical PNG, one-pixel change, dimension mismatch. |
| Integration | 3 passed. Guard rejects Compose port 5434, rejects an unmarked env, accepts only port 5436 / database `queueora_cs01` / Valkey 6381 / empty `OPENAI_API_KEY`. |
| `pnpm test` run 1 and run 2 | Each: 3 files, 9 tests, exit 0. No retries. |
| Security | 1 passed (parent path rejected), 1 failed (sibling prefix `queueora-cs01-media-evil` was accepted). Exit 1. This is R16. |
| E2E | Two consecutive runs after the baseline lock: 4 passed each (about 4.4s and 4.3s). Signed-out login returns 200 and `/dashboard` redirects to `/login` on desktop 1280×720 and Pixel 5. axe serious violations on login are exactly `color-contrast` (teal 3.74:1, coral 2.8:1). The first e2e run failed because it required zero violations. The assertion was changed to lock that existing id, not to hide a new one. |

Disposable containers: `queueora-cs01-pg` on host port 5436, database `queueora_cs01`, and `queueora-cs01-valkey` on 6381. Nine SQL files applied. 16 tables. Not the Compose ports 5434 and 6379. Playwright sets empty provider keys and does not load them from the shell for the server env. The guard refuses a non-empty `OPENAI_API_KEY`.

## Characterization inventory

| Area | Status |
| --- | --- |
| F1 signed-out dashboard and login HTTP | Passing in Playwright |
| F1 signed-in dashboard, workspace switch, membership, cross-org API | Blocked. No synthetic session was signed in. |
| F2 Ideas create, edit, delete, gallery, tags, AI, expand, handoff | Blocked. Needs that session. |
| F3 Create Post caption, template, upload, draft | Blocked. |
| F4 Approval, schedule, queue | Blocked. Draft-does-not-publish was not executed. |
| F5 MIME and size rules | Passing as unit checks of the current functions. Retrieval and gallery import were not executed. Traversal parent path passes. Sibling prefix fails closed as a red security test. |
| F6 Caption and idea parsers, missing key, log redaction | Partial. Language and tone parsers pass. Live or stubbed HTTP parsing of caption and idea routes was not run. |

This is not full application coverage.

## Visual and accessibility

Login screenshots were written under Playwright `test-results` for desktop and mobile during the passing redirect test. They are characterization evidence. They are not approved goldens and not Figma references. Ideas, the idea editor, and Create Post were not captured. English is the login default. Bangla and dark theme were not switched in automation. Fonts on the page are the app's Geist and Noto Sans Bengali, not a certified design font.

## Architecture

Refinements for later packages are in `docs/creative-studio/ARCHITECTURE.md` under "CS-01 architecture refinements". They were not implemented.

## Package split

| Id | Scope | State |
| --- | --- | --- |
| CS-01A | Runner, guards, public login, red R16 test | Submitted locally as `fbe854b`. Not accepted. |
| CS-01B | Synthetic users, real sign-in, workspace and cross-tenant HTTP checks | Submitted as `b3e0d16`. Not accepted. |
| CS-01B-R1 | Harness corrections from the independent review | This change. Not accepted. |
| CS-01C | Ideas behavior | Not started |
| CS-01D | Create Post behavior | Not started |
| CS-01E | Visual matrix and accessibility beyond the login baseline | Not started |
| CS-01F | Integrated acceptance | Not started |

## CS-01B fixtures

`node tests/harness/seed-cs01.mjs` with `QUEUEORA_CS01=1`, `DATABASE_URL` ending in `:5436/queueora_cs01`, `MEDIA_STORAGE_PATH` containing `queueora-cs01-media`, and an empty `OPENAI_API_KEY`. The script does not load the repository `.env`. Playwright `globalSetup` runs it before browser tests.

| Id | Role |
| --- | --- |
| `cs01-org-a` / `cs01-user-owner-a` | Owner. Also a member of org B. |
| `cs01-user-member-a` | Member of org A only. |
| `cs01-org-b` / `cs01-user-owner-b` | Owner of org B only. |

Emails are `cs01-owner-a@example.test`, `cs01-member-a@example.test`, and `cs01-owner-b@example.test`. The shared synthetic password is in `tests/fixtures/cs01-ids.ts`. It is not a production credential. Users are inserted with `email_verified=true` using Better Auth's password hash, then the browser signs in through `/login`. There is no cookie forge and no auth bypass.

Each org has one synthetic Facebook row (`access_token` value `fixture-not-a-token`), one gallery PNG, one idea, and one draft post.

Reset is the same seed command. Teardown of the containers is `node tests/harness/teardown-cs01.mjs`, which removes only `queueora-cs01-pg` and `queueora-cs01-valkey`.

The Next test server is started with `node --import ../../tests/harness/block-outbound.mjs`, which rejects `fetch` to any host other than loopback. Playwright aborts browser requests that are not loopback. Provider keys in the server env are empty strings, which Next will not replace from `.env`.

## Audit drift

The 71-advisory count was produced by `pnpm audit` on the frozen tree **before** Vitest and Playwright were installed. CS-01 devDependencies are not the source of the three-advisory increase over M0A's 68. M0A did not record GHSA ids, so which three advisories were added, and whether they are new publications or a resolver change inside the pre-existing lockfile, is **inconclusive**. The critical set is still `next`, `better-auth`, `shell-quote`, and `cross-spawn`. No upgrade was applied.

## CS-01B-R1

Independent review rejected CS-01B. This package changes the harness only. It does not change application behavior, UI, CSS, schemas, or migrations, and it does not remediate R16 or R20.

| Finding | Disposition |
| --- | --- |
| E2E 10 passed / 2 failed, then 11 passed / 1 failed | Replaced by one matrix of 14 tests: setup (invalid password, rate limit, three real sessions), desktop-public, mobile, owner workspace, member authorization, sign-out. |
| Mobile accessibility baseline failed | Separate `desktop-public` and `mobile` node lists in `tests/fixtures/a11y-login.ts`, compared by selector, impact, and contrast ratio. |
| Forged-organization result was intermittent | The HTML 200 came from an unauthenticated redirect: a new browser context did not send storage-state cookies until a page was opened. The test now opens owner B's dashboard, then requires HTTP 404 and `application/json`. Postgres must show the new idea on org A and no row on org B. |
| Authentication tests waited on the rate limit | Better Auth's built-in `/sign-in` rule is 3 requests per 10 seconds. One setup test records the invalid-password alert and expects HTTP 429 on the 4th sign-in, then waits for the server `Retry-After` before the three real logins. Functional tests do not retry. |
| Reset left UUID rows | `pnpm test:cs01:reset` drops and recreates `queueora_cs01`, flushes Valkey, and deletes the media directory. The integration test inserts a random user id and asserts it is gone after reset. |
| Outbound isolation was only fetch and Playwright abort | The Next server, migrate, and seed load `tests/harness/acceptance-preload.mjs`, which rejects TCP connects except `127.0.0.1` ports 5436, 6381, and 3011. Playwright also aborts any other URL. This is not an OS firewall. |
| Build and tests could load `.env` | Acceptance processes receive `acceptanceEnv()` only. The preload returns empty contents for `.env` reads. Migrate logged `injected env (0)`. A unit test spawns a child with a parent sentinel and expects exit 0. Repository `.env` files are not modified. |
| Database and media checks were substrings | URL parser requires protocol, host `127.0.0.1`, port, and database name. Media path must resolve to `storage/queueora-cs01-media`. |
| Typecheck and build used cache | `pnpm test:typecheck` and `pnpm test:build` pass `--force`. The three cycles reported `Cached: 0`. |

### Lifecycle

Containers `queueora-cs01-pg` (`postgres:16-alpine`, `127.0.0.1:5436` to 5432, database `queueora_cs01`) and `queueora-cs01-valkey` (`valkey/valkey:8-alpine`, `127.0.0.1:6381` to 6379) carry label `queueora.acceptance=cs01b-r1`. Destructive commands inspect that label, image, and binding first.

### Isolation limits

The socket hook does not cover a browser process, a native addon, or a future FFmpeg subprocess that is started without the preload. Those paths are a blocker before any paid-provider test. Dependency installation is outside this runtime. No external provider was contacted. The network probes use the TCP allow-list and a documentation address `203.0.113.10`; they do not dial production.

### Accessibility

Desktop login baseline has five serious `color-contrast` nodes. Mobile has the three shared nodes and not the Language or Theme toggles. Screenshots under `test-results` are characterization only, not Figma goldens (D9). R19 stays open.

### Session revocation

The sign-out test uses `tests/.auth/owner-a.json` after the owner tests have finished, so it does not log in again and does not clear the member or owner B states. It expects a redirect when the old cookie is replayed and a lower `session` row count. Credentials are not printed. R20 is not closed.

### Harness probes

A temporary Vitest file rejected an unsafe database host, the `socialbd` database name, a sibling media path, TCP `203.0.113.10:443`, a new accessibility node, and an HTML content type. `expect(true).toBe(false)` failed the run. The file was deleted. The same guards remain in `tests/integration/env-guard.test.ts` and `tests/unit/a11y-baseline.test.ts`. The UUID reset is `tests/integration/disposable-services.test.ts`.

### Three cycles (2026-12-08)

Recorded after the rate-limit setup change. `pnpm test:security` exit 1 is required.

| Cycle | test | integration | e2e | security | typecheck | build |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 12 passed, exit 0, 4.8s | 8 passed, exit 0, 4.0s | 14 passed, exit 0, 30.6s | R16 failed, exit 1, 2.3s | exit 0, 9.3s, 0 cached | exit 0, 42.5s, 0 cached |
| 2 | 12 passed, exit 0, 5.1s | 8 passed, exit 0, 4.3s | 14 passed, exit 0, 31.5s | R16 failed, exit 1, 2.0s | exit 0, 8.9s, 0 cached | exit 0, 39.4s, 0 cached |
| 3 | 12 passed, exit 0, 4.8s | 8 passed, exit 0, 4.2s | 14 passed, exit 0, 30.5s | R16 failed, exit 1, 2.1s | exit 0, 9.5s, 0 cached | exit 0, 38.7s, 0 cached |

An earlier trio in the same session failed E2E because owner B's login was the 4th sign-in inside the 10-second window. That failure is why the rate-limit test now consumes the window and waits for `Retry-After` before creating sessions.

## CS-01C

Ideas characterization is `docs/CS-01C-IDEAS.md`. The harness corrections in that package are the socket argument parser, the sanitized typecheck and build wrapper, and the restored member workspace-list assertion. R21 is a new failing security test. R16 stays failing.

## CS-01D

Create Post characterization is `docs/CS-01D-COMPOSER.md`. Harness corrections are Vitest worker environment isolation and rejection of socket arguments that are not an identified local IPC path or an allow-listed loopback port. R16 and R21 stay failing. R22 is the caption-only save defect and was not fixed.

2026-12-08 results after the composer tests were stable:

| Cycle | test | integration | e2e | security | typecheck | build |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 20 passed, 5.0s | 9 passed, 4.2s | 35 passed, 48s | 2 failed, 2 passed, exit 1, 3.1s | exit 0, 8.7s, Cached 0 | exit 0, 22.5s, injected env (0), Cached 0 |
| 2 | 20 passed, 4.8s | 9 passed, 4.2s | 35 passed, 45.6s | 2 failed, 2 passed, exit 1, 3.0s | exit 0, 8.5s, Cached 0 | exit 0, 22.3s, injected env (0), Cached 0 |

Security failures are the R16 sibling prefix and the R21 foreign campaign. The worker-env test passed in both the integration and security workers, with dotenv `injected env (0)`.

## CS-01E

Visual and accessibility characterization is `docs/CS-01E-VISUAL.md`. The mobile composer check now requires `/dashboard/composer` after the saved session shows the active workspace. `pnpm test:defects` is a separate red suite.

## Reviewer

Use a fresh context. Read this file and `docs/CS-01F-FINAL-FOUNDATION.md`. Run setup, `pnpm test`, integration, `pnpm test:e2e`, `pnpm test:cs01:visual`, defects, and security. Security must fail on R16 and R21. Defects must fail on R22 and R23. Confirm `injected env (0)` and `Cached: 0`. Then teardown. Do not mark owner acceptance. Do not start CS-02.
