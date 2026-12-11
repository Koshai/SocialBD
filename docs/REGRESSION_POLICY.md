# Regression policy

CS-01A, CS-01B, and CS-01B-R1 established a partial suite. Authenticated navigation is not Ideas or Create Post acceptance. On 2026-12-08, three consecutive cycles each passed `pnpm test` (12 tests) and `pnpm test:integration` (8 tests). `pnpm test:security` fails on R16 and R21 and must stay failing. `pnpm test:defects` fails on R22 and R23 and must stay failing. `pnpm test:e2e` is the functional browser suite. `pnpm test:cs01:visual` is the separate visual suite. `pnpm test:regression` runs unit and integration tests, both Playwright configs, then security. It does not run setup, typecheck, build, defects, or teardown. Invoke it only after `pnpm test:build` has produced a `.next` directory from the same Next.js version, because both Playwright configs use `next start`. A nonzero security exit stops that command. When the full sequence is run by hand, a nonzero defect or security exit must not skip the remaining commands or teardown. A red security or defect gate means the product is not green. `pnpm test:e2e` covers desktop and Pixel 5, including login accessibility, real Better Auth sessions, workspace switching, cross-tenant JSON checks, member approval denial, and sign-out. Ideas, Create Post, approval, scheduling, and gallery behavior have no executed product characterization beyond those guards. Login screenshots are evidence, not goldens. Lint remains red from M0A. Typecheck and production build for this package used `turbo --force` (0 cached tasks).

## Cumulative protection

Every component that becomes accepted adds regression coverage for the behavior that was actually executed. A registry row without an executed test does not add protection.

Before a changed component is accepted:

1. Run its direct tests.
2. Identify dependents from `docs/COMPONENT_REGISTRY.md` and test those dependents.
3. Run the application journeys those dependents belong to.
4. Run the complete regression suite that exists.
5. List baseline failures that already existed apart from failures this change introduced.

A change to canonical tokens, shared styles, global fonts, or shared primitives runs the application-wide visual regression suite once that suite exists. Until it exists, the report says application-wide visual protection is absent.

Do not claim protection for behavior that has no executed test.

Future Live Agent packages must run the ordinary acceptance lifecycle and the dedicated agents gate: `pnpm test:cs01:setup`, `pnpm test:agents:build`, `pnpm test:agents:e2e`, and `pnpm test:cs01:teardown`, with `PLAYWRIGHT_BROWSERS_PATH` set to the local Playwright browsers directory. The ordinary suite stays feature-off. The agents suite sets `NEXT_PUBLIC_AGENTS_ENABLED=true` and `QUEUEORA_ACCEPTANCE_WEB_DIST=.next-agents` itself. Count the 4 repeated authentication setup tests once. The accepted combined non-duplicated total is 175.

## When coverage exists

Before an integration is called accepted:

1. The cumulative steps above were run.
2. The report lists any owner-accepted exception by decision id.

A new component does not skip older accepted components.

## Classification of a red test

- Product defect: fix inside the approved package, or stop and mark Blocked if the fix exceeds the package.
- Environment defect: fix the harness, do not change the assertion to match the bug.
- Intended change: only with a design revision or an owner exception. Update the golden in the same checkpoint and keep the previous golden hash in the report.

## What is not regression

A manual click without a recording. A story that renders but has no assertion. A screenshot that was generated from the implementation and then compared to itself.
