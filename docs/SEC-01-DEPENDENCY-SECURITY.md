# SEC-01 dependency security

**Owner acceptance:** SEC-01 is accepted as partial dependency security remediation at `b416cdd545ade496e8bed2666884e2ad7787ea69`. This is not complete dependency security acceptance, production security acceptance, deployment acceptance, visual design acceptance, or product acceptance. No further dependency remediation is authorized by that acceptance.

Audit date: 2026-12-09. Unique advisories went from 77 to 14. Affected dependency paths went from 1,180 to 66. Final advisory-module records: 17. Final unique severity: critical 3, high 2, moderate 6, low 3. Unique advisories, paths, and module records are different counts. Unresolved findings stay open. GHSA-q2hr-2g5m-vwhr was removed by the brace-expansion 5.0.12 correction.

Independently verified cumulative regression on the corrected lifecycle (production build before browser suites): 23 unit/component/visual utilities, 9 integration, 35 functional E2E, 45 visual (112 passing executions across those commands). Security 2 passed and 2 failed. Known defects 4 passed and 4 failed. Frozen-lockfile install succeeded. Clean uncached typecheck and build succeeded. Linux production packaging is unverified. Characterization captures that differed in any earlier comparison stay ineligible as visual references.

Starting commit: `e505cb87bd64ea6eb77de93a6f2fb4c90f5b9043` (`origin/main` after pull request #6). Branch: `fix/sec-01-dependency-security`. Local `main` was left at `b860ec05a8bf3d1517b7bc12eb2d15e4fca344c4`.

Audit date: 2026-12-09. Source: GitHub Security Advisories through `pnpm audit` (pnpm 11.1.2) against the committed lockfile. Registry metadata for selected versions was checked with `npm view`. Machine-readable output stayed in gitignored `test-results/sec01-audit-*.json`.

## Starting direct versions

| Package | Workspace | Installed before | Selected |
| --- | --- | --- | --- |
| next | apps/web | 16.2.6 | 16.4.5 |
| eslint-config-next | apps/web | 16.2.6 | 16.4.5 |
| better-auth | apps/web | 1.6.11 | 1.6.35 |
| @better-auth/drizzle-adapter | apps/web | 1.6.11 | 1.6.35 |
| sharp | apps/web | 0.34.5 | 0.35.6 |
| drizzle-orm | packages/db | 0.40.1 | 0.45.4 |
| vitest | root | 3.2.4 | 3.2.7 |
| react / react-dom | apps/web | 19.2.4 | unchanged |
| bullmq / ioredis | worker and web | unchanged | unchanged |
| drizzle-kit | packages/db | 0.30.4 | unchanged |
| pg | packages/db | 8.20.0 | unchanged |

Node 22.17.1 and pnpm 11.1.2. Engines remain `node >=20.9 <23`. pnpm was not self-updated.

## Pre-remediation audit

`pnpm audit --json` on the frozen tree at `e505cb8`: 77 unique advisories and 1180 dependency paths. Severity of those paths: low 3, moderate 25, high 38, critical 11. A `--prod` run reported 55 advisories and 137 paths, and it still listed some development tools, so production exposure was classified from path prefixes and `findings[].dev`, not from the prod flag alone.

The historical 71-advisory inventory is obsolete. Unique advisories are not the same count as affected paths. A package that the scanner omits is not certified safe.

Pre-remediation acceptance, with Docker running and before any version change: unit/component/visual utilities 23 passed; integration 9 passed; functional E2E 35 passed; visual 44 passed and 1 failed; defects 4 passed and 4 failed; security 2 passed and 2 failed; uncached typecheck and build succeeded; injected env (0). The visual failure was an existing axe selector swap on desktop Ideas (`a > .shadow-sm.hover\:opacity-90.bg-primary` versus `.shadow-sm.hover\:opacity-90.rounded-md`) for the same contrast 3.74. It was recorded before any dependency edit. An earlier cycle failed only because Docker was stopped. That cycle is not the baseline.

Expected red tests stayed R16, R21, the three R22 caption-only composer operations, and R23.

## Selected upgrades

Smallest published versions that clear the advisories on the current major line:

- Next.js 16.4.5 clears the Next criticals that required `>=16.4.1` and the moderates that required `>=16.4.5`. Next 16.5.1 and Next 17 were not taken.
- better-auth 1.6.35 is the latest 1.6 release. It clears GHSA-86j7-9j95-vpqj (`>=1.6.13`) and GHSA-qq9h-g4jm-xgf3 (`>=1.6.22`). Advisories that require 1.7 were not applied in this package.
- sharp 0.35.6 covers `>=0.35.5`.
- drizzle-orm 0.45.4 covers SQL identifier injection GHSA-gpj5-g38j-94v9 (`>=0.45.2`). drizzle-kit stayed 0.30.4. No SQL file was edited. Typecheck passed with this pair.
- vitest 3.2.7 covers critical GHSA-5xrq-8626-4rwp (`>=3.2.6`). Vitest 4 was not taken.

## Overrides

pnpm 11 ignores `package.json` `pnpm.overrides`. Overrides live in `pnpm-workspace.yaml`, which this pnpm version reads. Each override stays on the already-installed major. Remove an override when the parent package's own range is at or above the patched version.

| Override | Reason |
| --- | --- |
| zod 4.6.7 | Transitive through better-auth. Parent 1.6.35 still resolved 4.4.3. GHSA-mrhx-c7xc-m3w5 needs `>=4.6.6`. |
| shell-quote 1.11.0 | Optional `gel` dependency of drizzle-orm. 1.8.4 was not published as the high-severity floor; 1.9.0 cleared the earlier advisories and introduced GHSA-pqg4-j6r4-53mv (`>=1.11.0`). |
| postcss 8.5.23, nanoid 3.3.20, source-map-js 1.2.2 | Vite and Tailwind still resolved vulnerable 8.5.14 / 3.3.12 / 1.2.1. |
| browserslist 4.28.7 | Next `styled-jsx` path. |
| js-yaml 4.3.2, cross-spawn 7.1.1, brace-expansion 1.1.21 and 5.0.12 | ESLint and TypeScript-ESLint development paths. 1.1.20 was one release behind the 1.x range of GHSA-q2hr-2g5m-vwhr. The first submission pinned major 5 at 5.0.11. The 2026-12-09 closure re-audit still reported that advisory for `>=5.0.0 <5.0.12`. Registry metadata lists 5.0.12 as a published release. The major-5 selector was moved to 5.0.12, the smallest version that satisfies the advisory. Major 1 stayed at 1.1.21 because that re-audit did not list a 1.x range. 5.0.13 and 5.1.x were not taken. |

No `pnpm.peerDependencyRules` and no `audit --fix`.

## Not applied

These need a major line change or an authentication-library migration. They are a separate proposal, not silent acceptance.

| Advisory | Package | Patched | Why stopped |
| --- | --- | --- | --- |
| GHSA-965c-763c-88jm critical; GHSA-r4xp-prcw-77qf high; GHSA-q84f-53jg-9ppm high; GHSA-44jh-23m7-hpcf low | better-auth 1.6.35 | `>=1.7.7` (device-login finding `>=1.7.0-rc.3`) | 1.7 is a new authentication line. Current `apps/web/src/lib/auth.ts` uses email/password and the organization plugin. The OAuth-state and OAuth-proxy advisories still apply to the installed library if those routes are present. A 1.7 upgrade needs its own compatibility review. |
| GHSA-5gmw-xhrv-c9v3 and GHSA-85c8-ppgw-ccpr critical | tinypool via vitest 3.2.7 | tinypool `>=2.1.2` | Vitest 3 depends on tinypool 1.x. The patched line is 2.x, which this audit pairs with Vitest 4. Test and CI exposure, not the Next server. |
| GHSA-82fw-gwwq-j7x9 moderate; GHSA-qxg6-89mg-rqv8 moderate | vitest and @vitest/mocker | `>=4.1.11` / `>=4.1.12` | Same Vitest 4 migration. |
| GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 moderate | minimatch | `>=11.0.8` | ESLint parents use minimatch 3/9/10. Forcing 11 is a major API jump. Development only. |
| GHSA-67mh-4wv8-2f99 moderate; GHSA-g7r4-m6w7-qqqr low | esbuild | `>=0.24.3` / `>=0.28.1` | Vite pins the esbuild it was built with. An override can break the bundler. |
| GHSA-4x5r-pxfx-6jf8 low | @babel/core | `>=7.29.1` | Transitive through Next and ESLint. Left for a parent bump. |
| GHSA-w5vr-8v7q-w6rv moderate | baseline-browser-mapping | `>=2.11.0` | Transitive browsers data. Left for a parent bump. |

## Post-remediation audit

The first SEC-01 writeup treated `metadata.vulnerabilities` as path counts and added them to 19. That object is the advisory-module record count, not the path count.

Independently verified audit of `6e4b132` before this closure, confirmed by a 2026-12-09 re-audit of that same tree: 15 unique advisories, 80 affected dependency paths, 18 advisory-module records. Unique severity: 3 critical, 2 high, 7 moderate, 3 low. The closure re-audit's metadata was low 5, moderate 8, high 2, critical 3 (18 records). The earlier "moderate 9" figure is the mislabeled metadata value from the first writeup, not a separate path count.

Closure correction audit, same date, after brace-expansion 5.0.12 only:

| Scope | Unique advisories | Module records | Paths | Unique severity |
| --- | --- | --- | --- | --- |
| Full | 14 | 17 | 66 | critical 3, high 2, moderate 6, low 3 |
| `pnpm audit --prod` | 11 | 14 | 23 | critical 3, high 2, moderate 3, low 3 |

Full metadata after the correction: low 5, moderate 7, high 2, critical 3. Production metadata: low 5, moderate 4, high 2, critical 3. The `--prod` flag still lists Vitest, Tinypool, esbuild, and Babel, so it is not a packaged-runtime inventory.

GHSA-q2hr-2g5m-vwhr is gone. That is the only advisory removed by this correction (14 major-5 paths). No new advisory appeared. The other 14 unique advisories are unchanged and are not claimed fixed.

The three remaining critical unique advisories are the two Tinypool findings and GHSA-965c-763c-88jm. The two high unique advisories are the remaining better-auth 1.7 findings. shell-quote 1.9.0 briefly added GHSA-pqg4-j6r4-53mv during the original remediation; 1.11.0 removed it before the acceptance cycles. That was a real dependency change, not a feed change.

Original Next, sharp, drizzle-orm, and vitest 3.2.4 criticals that had a same-major patch are remediated. Transitive zod, shell-quote, postcss, nanoid, source-map-js, browserslist, js-yaml, cross-spawn, and brace-expansion findings that had a same-major patch are remediated by override, including GHSA-q2hr-2g5m-vwhr after 5.0.12. better-auth 1.7 findings and tinypool 2.x findings remain vulnerable. minimatch, esbuild, Babel, baseline-browser-mapping, and Vitest 4 findings are awaiting a parent or major upgrade.

## Better Auth residuals (SEC-01A)

Installed version remains 1.6.35. None of these is patched on that line. `apps/web/src/lib/auth.ts` enables email/password and the organization plugin, plus `nextCookies`. It does not register magic link, an OAuth proxy, or device authorization. This closure does not enable those plugins.

| Advisory | Installed | Agent B disposition |
| --- | --- | --- |
| GHSA-965c-763c-88jm critical | Affected | Required Magic Link and OAuth sign-in functionality is absent from the current configuration. |
| GHSA-r4xp-prcw-77qf high | Affected | OAuth Proxy is not registered. |
| GHSA-q84f-53jg-9ppm high | Affected | Device authorization is not registered. |
| GHSA-44jh-23m7-hpcf low | Affected | Applicable concurrent PostgreSQL rate-limiting vulnerability. |

Applicability changes if a later change registers magic link, OAuth sign-in, an OAuth proxy, or device authorization, or if rate-limit storage is pointed at PostgreSQL in a way this configuration does not currently declare. Absence of those plugins is a configuration assumption, not a patch. SEC-01A is the proposed Better Auth 1.7 compatibility and security package. It is not implemented. It remains a production release gate.

## Vitest and Tinypool residuals (SEC-01B)

Both critical Tinypool advisories remain: GHSA-5gmw-xhrv-c9v3 (`<=2.1.0`, patched `>=2.1.1`) and GHSA-85c8-ppgw-ccpr (`<2.1.2`, patched `>=2.1.2`). Vitest GHSA-82fw-gwwq-j7x9 and @vitest/mocker GHSA-qxg6-89mg-rqv8 still need Vitest 4.1.11 or newer. Audit paths, marked `dev: false` by pnpm even though they are not application dependencies:

- `.>vitest>tinypool` and `.>vitest>@vitest/mocker` from the workspace devDependency vitest 3.2.7.
- `apps__web>better-auth>vitest>tinypool` and the matching mocker path.

better-auth 1.6.35 lists vitest only as a devDependency (`^4.1.10`) and an optional peer (`^2 || ^3 || ^4`). It is not in `dependencies`. The published `files` entry is `dist` only. A search of `apps/web/node_modules/better-auth/dist` found no `tinypool` string. pnpm still links the workspace Vitest through that optional peer, which is why the audit path exists. That link is installed in the workspace. It is not a better-auth runtime dependency and not part of the packaged `dist`. Whether a Linux production image copies `node_modules` in a way that includes that peer was not verified. Do not treat Tinypool as absent from every production artifact. SEC-01B is the proposed supported Vitest and worker-dependency package. Tinypool 2.x is not forced onto Vitest 3. SEC-01B is not implemented. Developer and CI runs of Vitest do execute Tinypool. The Next server does not import it from application source.

## Application changes

No application source, schema, or migration change. Typecheck passed with drizzle-orm 0.45.4 and drizzle-kit 0.30.4.

Next 16.4 `next start` refuses a `.next` directory produced by 16.2 (missing `server/preview-props.json`) and refuses a missing build. A compatible production build must exist before any browser suite. The standard sequence is `pnpm install --frozen-lockfile`, `pnpm test:cs01:setup`, `pnpm test`, `pnpm test:integration`, `pnpm test:typecheck`, `pnpm test:build`, `pnpm test:e2e`, `pnpm test:cs01:visual`, `pnpm test:defects`, `pnpm test:security`, `pnpm test:cs01:teardown`. A nonzero defect or security exit is expected for R16, R21, R22, and R23 and must not skip the remaining commands or teardown. `pnpm test:regression` runs unit and integration tests, then both Playwright configs, then security. It does not build, and it does not run defects, typecheck, setup, or teardown. It requires the same compatible `next start` build before it is invoked. Its security failure stops that one command; it is not a product pass.

## Regression

Two valid cycles ran against a Next 16.4.5 production build, frozen lockfile, sanitized env, injected env (0), and uncached typecheck and build (`Cached: 0`).

Cycle A (second scripted pass, after the 16.4.5 build): setup 0 (6.6s), unit 23 passed (6.4s), integration 9 passed (5.5s), E2E 35 passed (55.0s), visual 45 passed (55.7s), defects 4 failed and 4 passed (28.3s), security 2 failed and 2 passed (4.1s), typecheck 0 (18.8s), build 0 (20.6s), teardown 0 (2.9s).

Cycle B (confirming pass, existing 16.4.5 build, fresh setup): setup 0 (6.6s), unit 23 passed (6.0s), integration 9 passed (5.2s), E2E 35 passed (55.5s), visual 45 passed (56.3s), defects 4 failed and 4 passed (28.7s), security 2 failed and 2 passed (4.6s), typecheck 0 (16.8s), build 0 (20.0s), teardown 0 (2.7s).

The first scripted browser pass failed because the leftover Next 16.2 `.next` directory had no `server/preview-props.json`. A later pass that deleted `.next` before `next start` failed because the lifecycle runs the browser suites before `pnpm test:build`. Those two passes are environment failures, not product regressions.

R16, R21, R22, and R23 stayed red. R20's sign-out TypeError was not reproduced in the passing E2E runs and is not closed. The pre-remediation desktop Ideas axe selector swap (`a > .shadow-sm.hover\:opacity-90.bg-primary` versus `.shadow-sm.hover\:opacity-90.rounded-md`, contrast 3.74) was not reproduced in the post-remediation visual runs, including the independent cycle. That does not make it permanently resolved. Baselines were not rewritten. No characterization capture becomes an approved reference. Every capture that differed in any earlier comparison stays ineligible, including the closure comparison of 32 identical and 15 not identical, the implementation comparison of 33 identical and 14 not identical, and the independent comparison of 36 identical and 11 not identical. The union of those differences stays ineligible, not only the 11 from one run.

Authentication coverage in the existing E2E suite (anonymous routes, sign-in, invalid credentials, rate limit, session, workspace selection and switching, member restrictions, owner and member authorization, cross-tenant denial, sign-out) passed in the valid cycles. No assertion was weakened.

## Closure verification

2026-12-09, after brace-expansion 5.0.12 only. `pnpm install --frozen-lockfile` was already up to date. `pnpm why brace-expansion@5.0.12` resolves one copy through minimatch 10.2.5 and `@typescript-eslint/typescript-estree`, used by `eslint-config-next`. `pnpm --filter @socialbd/web exec eslint src/lib/auth.ts` exited 0. The root `pnpm exec eslint` binary is not installed; that miss is not an ESLint failure.

One acceptance cycle in the corrected order, sanitized env, injected env (0), uncached typecheck (`Cached: 0` of 5) and build (`Cached: 0` of 2): setup 0 (6.4s), 23 unit (7.4s), 9 integration (5.3s), typecheck 0 (16.3s), build 0 (21.3s), 35 E2E (54.6s), 45 visual (52.7s), defects 4 failed and 4 passed (27.3s), security 2 failed and 2 passed (4.4s), teardown 0 (2.6s). R16, R21, the three R22 operations, and R23 stayed red. No unexpected failure.

A search of `apps/web/.next` JavaScript after that build found no `tinypool` string. That is this local Next output only. Linux production packaging remains unverified.

## Rollback

No database rollback is required. Restore `package.json`, `apps/web/package.json`, `packages/db/package.json`, `pnpm-lock.yaml`, and `pnpm-workspace.yaml` from `e505cb87bd64ea6eb77de93a6f2fb4c90f5b9043`, then run `pnpm install --frozen-lockfile` and `pnpm test:build` before `next start`.

## Release blockers still open

- better-auth GHSA-965c-763c-88jm (critical) and the two high 1.7 advisories. Needs a separately authorized 1.7 compatibility package.
- tinypool criticals on the Vitest 3 workspace path and the optional better-auth peer path. SEC-01B. Test and CI execution. Linux packaging unverified.
- R16 and R21 remain product defects and are out of SEC-01 scope.
- SEC-01 is partial dependency remediation, not production security acceptance. SEC-01A remains a production release gate.
