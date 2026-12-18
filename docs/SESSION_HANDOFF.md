# Session handoff

**Project status:** CS-01 is accepted and merged as testing infrastructure and characterization through GitHub pull request #6 at `e505cb8`. That is not production, security, accessibility, visual design, or Figma acceptance. SEC-01 is accepted at `b416cdd` as partial dependency remediation only. That is not complete dependency security, production security, deployment, visual design, or product acceptance. SEC-02 is accepted at `8ba2f70` as media containment and actual image validation only, with the limitations in `docs/SEC-02-MEDIA-SECURITY.md`. That is not production security certification, deployment, product, Figma, or SEC-06 acceptance. SEC-03 is accepted at `500cb94`. FIX-01 is accepted at `b959b5d` as the R22 caption-only correction only. R16, R21, and R22 are remediated in their accepted packages. R23 remains open under SEC-05. R24 records the Instagram full-edit image gap from pull request #10 and is not remediated. R25 records the unbounded gallery list and is not remediated. Dependency audit remains 14 unique advisories and 17 module records, not patched. No Figma reference is approved.  
**Governance status:** M0B closure remains in force for implementation outside an authorized package  
**Active implementation work package:** IMG-03-LIVE review correction is pull request #20 at `852141d` on `feat/img-03-live`. IMG-03-LIVE-R1 succeeded as job `736bbc4d-59ee-4a4e-91d0-0df1570e359c` on the isolated pilot database `queueora_img03_pilot`. Estimated cost `$0.0351`, actual cost `$0.038595`. The generation request included no product image id. The generated scene is preserved. Do not generate another image.  
**Approved next component:** none. IMG-04 is not started. Its designated scene input is `docs/creative-studio/img-03-live-r1/generated-scene.jpg`. Do not start LA-01B, SEC-01A, SEC-01B, SEC-04, SEC-05, SEC-06, or VID-01.  
**Browser suites:** `pnpm test:build` deletes `apps/web/.next`, builds `@socialbd/db` and `@socialbd/worker` through Turbo, then runs an uncached Next.js production build under the sanitized preload. `next start` uses that output. Future Live Agent packages also run `pnpm test:cs01:setup`, `pnpm test:agents:build`, `pnpm test:agents:e2e`, and `pnpm test:cs01:teardown`. That suite uses `apps/web/.next-agents` only when `QUEUEORA_ACCEPTANCE_WEB_DIST=.next-agents`. Known nonzero defect and security exits do not skip teardown.  
**Verified remote baseline:** `4d8a2762c00accf5865c55610c985319bfe0d513` (`origin/main`, pull request #11). Local `main` remains `b860ec05a8bf3d1517b7bc12eb2d15e4fca344c4` and was not reset.  
**Branch:** `fix/la-01a-agent-routing` from `4d8a276`. Accepted at `257350e`. Implementation commits `cbac2a0`, `4d6a38f`, and `257350e` are preserved. FIX-02 remains accepted at `066462a`.  
**Report:** `docs/CS-01-ACCEPTANCE.md`  
**Known risks:** preserved in `docs/M0A_BACKLOG.md` and `docs/RISK_REGISTER.md`  
**Creative Studio record:** `docs/creative-studio/CS-00.md` and `docs/creative-studio/ADDENDUM.md` (provisional: Nano Banana 2.1 for images, Omni 1.2 Flash for generative video, existing OpenAI chat unchanged)  
**No automatic next milestone.** Resume only upon explicit owner authorization.

**Previous branch:** `governance/m0b-component-workflow` at `816d9f4` (tree matches `origin/main`)  
**Date:** 2026-12-07

## M0A record (still valid)

**Milestone:** M0A discovery and governance  
**Date:** 2026-12-01  
**Baseline:** branch `main`, commit `b860ec05a8bf3d1517b7bc12eb2d15e4fca344c4`, tracking `origin/main`  
**Commit subject:** Agents: fix comment replies, one live agent per channel across workspaces  
**Author:** Syed Akbar  
**Tags:** none  
**Other local branches:** `agents` (`8a814c0`), `feature/calendar-post-edit-copy` (`2acb253`), `feature/perf-audit` (`b916d36`). They were not checked out.  
**Stash:** empty  
**Start of session:** clean working tree

## Environment

| Tool | Result |
| --- | --- |
| Windows | 11 Home, 10.0.26200 |
| PowerShell | 5.1.26100.9818 |
| Git | 2.47.1.windows.1 |
| Node.js | v22.17.1 (satisfies `>=20.9.0 <23`) |
| pnpm | 11.1.2 (matches `packageManager`; warns that `package.json` `pnpm.onlyBuiltDependencies` is ignored; `pnpm-workspace.yaml` `allowBuilds` is the current setting) |
| npm | 10.9.2 |
| Docker | Client and engine 29.4.3. Engine was stopped at first check. Docker Desktop was started for disposable containers |
| Docker Compose | v5.1.4 |
| PostgreSQL client | `psql` not on PATH. Server used via Docker `postgres:16-alpine` |
| Redis / Valkey CLI | Not on PATH. Server used via Docker `valkey/valkey:8-alpine` |
| Cursor | 3.8.11 |
| Playwright | Not a project dependency. `npx playwright --version` downloaded CLI 1.65.1. Browsers were not installed |

## Commands

Disposable containers `queueora-m0a-pg` (host 5435, database `queueora_m0a`) and `queueora-m0a-valkey` (host 6380) were created for these commands and removed afterward. Compose ports 5434 and 6379 were not used. Provider credentials were blanked in the web and worker processes. No live post was sent.

| Command | Exit | Duration | Result |
| --- | --- | --- | --- |
| `pnpm install --frozen-lockfile` | 0 | ~1.6s | Already up to date. pnpm field warning |
| `pnpm lint` | 1 | ~8.5s | Turbo stopped on `@socialbd/worker` and `@socialbd/db`. Worker: 3 warnings, max 0. DB: 75 errors, 29 warnings |
| `pnpm --filter @socialbd/web lint` | 1 | ~10.3s | 17 errors, 3 warnings |
| `pnpm --filter @socialbd/ui lint` | 0 | ~2.8s | Clean |
| `pnpm typecheck` | 0 | ~5.9s | 5 tasks successful |
| `pnpm build` | 0 | ~58.4s | Next.js 16.2.6 compiled. Worker build is `tsc --noEmit` and emitted no files (Turbo warning) |
| `pnpm test` | 1 | | Script missing |
| `pnpm audit --audit-level=low` | 1 | ~2.1s | 68 advisories: 8 critical, 36 high, 21 moderate, 3 low |
| `pnpm db:migrate:all` on 5435 | 0 | ~2.4s | 9 SQL files applied |
| `pnpm db:migrate:all` again | 0 | ~2.0s | Same 9 files applied again. 16 tables. No history table |
| `next start -H 127.0.0.1 -p 3010` | listening | | Ready. Then stopped |
| Worker `tsx src/index.ts` | listening | | Logged queues `publish` and `meta-inbox`. Then stopped |
| `curl` `/`, `/login`, `/signup`, `/privacy`, `/terms` | 200 | | |
| `curl` `/dashboard`, `/api/posts` | 307 to `/login` | | No session |

`pnpm db:migrate:all` logged that it loaded the repo `.env`. The process environment already had `DATABASE_URL` pointed at port 5435. The tables were verified with `docker exec` on `queueora-m0a-pg`, so the disposable database received the SQL.

## Inconsistencies

- README: pnpm 9+ and web port 3000. Manifest: pnpm 11.1.2. Dev script: port 3001.
- Root `pnpm.onlyBuiltDependencies` is ignored by pnpm 11. Workspace `allowBuilds` lists the same packages.
- Two migration entry points: `db:migrate:all` (SQL replay) and `db:migrate` (`drizzle-kit migrate`) without a Drizzle journal.
- Worker `build` does not emit JavaScript. `start` runs TypeScript through `tsx`.
- `.env.example` is the documented setup file and is gitignored by `.env.*`.

## DokanSoft

The local DokanSoft checkout had no commits and no files. A Downloads archive contains installers only. No private wiki was found. Governance shape was taken from the requested document list. RoboWealth was read only as a local example of those document names. Neither tree was modified.

## M0B reference

InventoryPOSLite default branch `main` at `9dd44ddaf7fd93258855b80e158492d865386d8a` (2026-11-30, merge of `int-accept-c/m14c-customer-installer`). Read-only clone. Not modified.

Documents read: `AGENTS.md`, `.cursor/rules/00` through `06`, `docs/VISUAL_ACCEPTANCE_PROTOCOL.md`, `docs/ACCEPTANCE_E2E_AUTOMATION.md`, `docs/M1_2C_VISUAL_COMPARISON_REPORT.md`, `docs/POST_FUNCTIONAL_MVP_VISUAL_POLISH.md`. Related: Figma section of `AGENTS.md`, `docs/DESIGN_TOKENS.md` named from those files, `tools/visual_compare.py` named by the protocol.

## Closure

M0B governance is closed on this branch. Do not install Storybook or tests. Do not restyle UI. Do not start a component. Lint and audit remain red. Dormant status does not mean production is secure.
