# CS-01 acceptance report

**State:** CS-01A is a local submitted checkpoint (`fbe854b`), not accepted. CS-01B adds authenticated fixtures and is not accepted. CS-01C through CS-01F and CS-02 are not started.  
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
| `pnpm test:integration` | Environment guard |
| `pnpm test:e2e` | Playwright, port 3011, Chromium, timezone `Asia/Dhaka`, device scale 1 |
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
| CS-01B | Synthetic users, real sign-in, workspace and cross-tenant HTTP checks | This change. Not accepted. |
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

## Reviewer

Agent B should use a fresh context, read this file, and rerun `pnpm test`, `pnpm test:integration`, `pnpm test:security`, and `pnpm test:e2e`. Security must fail. Confirm `apps/web/package.json` still pins `next` 16.2.6 and that no route under `creative` was added. Do not mark owner acceptance.
