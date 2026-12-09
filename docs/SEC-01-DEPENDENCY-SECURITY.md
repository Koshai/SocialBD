# SEC-01 dependency security

Submitted local remediation. Not owner-accepted. Not pushed.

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
| js-yaml 4.3.2, cross-spawn 7.1.1, brace-expansion 1.1.21 and 5.0.11 | ESLint and TypeScript-ESLint development paths. 1.1.20 was one release behind GHSA-q2hr-2g5m-vwhr. |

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

After the upgrades and overrides: 15 unique advisories. Path counts: low 5, moderate 9, high 2, critical 3. The three critical paths are the two tinypool findings and GHSA-965c-763c-88jm. The two high paths are the remaining better-auth 1.7 findings. No new production advisory was introduced by the selected versions. shell-quote 1.9.0 briefly added GHSA-pqg4-j6r4-53mv; 1.11.0 removed it before the acceptance cycles.

Original Next, sharp, drizzle-orm, and vitest 3.2.4 criticals that had a same-major patch are remediated. Transitive zod, shell-quote, postcss, nanoid, source-map-js, browserslist, js-yaml, cross-spawn, and brace-expansion findings that had a same-major patch are remediated by override. better-auth 1.7 findings and tinypool 2.x findings remain vulnerable. minimatch, esbuild, Babel, baseline-browser-mapping, and Vitest 4 findings are awaiting a parent or major upgrade.

## Application changes

No application source, schema, or migration change. Typecheck passed with drizzle-orm 0.45.4 and drizzle-kit 0.30.4.

Next 16.4 `next start` refuses a `.next` directory produced by 16.2 (missing `server/preview-props.json`). Browser suites need a build from 16.4.5 before `next start`. Deleting `.next` and then running E2E before `pnpm test:build` fails for the same reason. That matches the existing script order, which starts the production server before the build step.

## Regression

Two valid cycles ran against a Next 16.4.5 production build, frozen lockfile, sanitized env, injected env (0), and uncached typecheck and build (`Cached: 0`).

Cycle A (second scripted pass, after the 16.4.5 build): setup 0 (6.6s), unit 23 passed (6.4s), integration 9 passed (5.5s), E2E 35 passed (55.0s), visual 45 passed (55.7s), defects 4 failed and 4 passed (28.3s), security 2 failed and 2 passed (4.1s), typecheck 0 (18.8s), build 0 (20.6s), teardown 0 (2.9s).

Cycle B (confirming pass, existing 16.4.5 build, fresh setup): setup 0 (6.6s), unit 23 passed (6.0s), integration 9 passed (5.2s), E2E 35 passed (55.5s), visual 45 passed (56.3s), defects 4 failed and 4 passed (28.7s), security 2 failed and 2 passed (4.6s), typecheck 0 (16.8s), build 0 (20.0s), teardown 0 (2.7s).

The first scripted browser pass failed because the leftover Next 16.2 `.next` directory had no `server/preview-props.json`. A later pass that deleted `.next` before `next start` failed because the lifecycle runs the browser suites before `pnpm test:build`. Those two passes are environment failures, not product regressions.

R16, R21, R22, and R23 stayed red. R20's sign-out TypeError was not reproduced in the passing E2E runs and is not closed. The pre-upgrade Ideas axe selector swap did not fail in the passing visual run (45 passed). Baselines were not rewritten.

Authentication coverage in the existing E2E suite (anonymous routes, sign-in, invalid credentials, rate limit, session, workspace selection and switching, member restrictions, owner and member authorization, cross-tenant denial, sign-out) passed in the valid cycles. No assertion was weakened.

## Rollback

No database rollback is required. Restore `package.json`, `apps/web/package.json`, `packages/db/package.json`, `pnpm-lock.yaml`, and `pnpm-workspace.yaml` from `e505cb87bd64ea6eb77de93a6f2fb4c90f5b9043`, then run `pnpm install --frozen-lockfile` and `pnpm test:build` before `next start`.

## Release blockers still open

- better-auth GHSA-965c-763c-88jm (critical) and the two high 1.7 advisories. Needs a separately authorized 1.7 compatibility package.
- tinypool criticals on the Vitest 3 worker. Needs a separately authorized Vitest 4 package. Test and CI exposure.
- R16 and R21 remain product defects and are out of SEC-01 scope.
